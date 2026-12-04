/* Telegrf — shared app code for the website and the Android app. */
(() => {
  'use strict';

  const CFG = window.CHER_CONFIG || {};
  // Every camera this page opens is remembered here, so it can always be switched off when nothing should be
  // using it (iPhone keeps showing "camera in use" if a single picture source is left running).
  const camTracks = new Set();
  (() => {
    const md = navigator.mediaDevices; if (!md || !md.getUserMedia) return;
    const orig = md.getUserMedia.bind(md);
    md.getUserMedia = async c => {
      const s = await orig(c);
      if (s.getVideoTracks().length) for (const t of s.getTracks()) camTracks.add(t);
      return s;
    };
  })();
  function releaseCamera() {
    setTimeout(() => {
      try { if (vid || (act && act.host) || cam || sharing) return; } catch (_) { return; }
      for (const t of camTracks) { if (t.readyState === 'live') { try { t.stop(); } catch (_) {} } camTracks.delete(t); }
      document.querySelectorAll('video').forEach(v => { const so = v.srcObject; if (so && so.getTracks && so.getTracks().every(t => t.readyState === 'ended')) v.srcObject = null; });
    }, 400);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseCamera(); });
  const PREFIX = 'cher-app-v1-';          // peer id prefix; must match on every device
  // Protocol version, sent in "hello": 4 = chat, 5 = heartbeat + resume, 6 = walkie-talkie, 7 = pause/stop,
  // 8 = translation, 9 = name + photo, 10 = sharp photos, 11 = groups.
  const PROTO = 29, GAME_PROTO = 29;   // 29 = checkers jump rule + leaving a game (v104), 28 = game mode (v99), 27 = chalkboard (v96), 26 = a reconnect is only finished once the other side says it's still in the call with us (v95). (v94 help and support needs no new messages) 25 = point on video, 24 = help me mode, 23 = class mode, 22 = record with everyone's consent, 21 = show a document, 12 = reactions, 13 = video, 14 = accept before joining, 15 = group video + Active, 16 = live reactions, 17 = edit/delete messages, 18 = money requests, 19 = polls, games, view-once, disappearing, 20 = share screen, draw, watch together
  let MAX_PEOPLE = 6;                      // everyone connects to everyone, so keep groups small (10 in class mode)
  const CHUNK = 60 * 1024;                 // one data-channel message
  const READ = CHUNK * 16;                 // how much to read from a file at once (~1 MB)
  const WINDOW = 32 * 1024 * 1024;         // max un-acknowledged bytes in flight (v3 peers)
  const ACK_EVERY = 4 * 1024 * 1024;

  const cap = window.Capacitor;
  const NATIVE = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
  // a phone or tablet browser (they can restart a page by themselves; computers don't)
  const MOBILE_WEB = !NATIVE && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const nativeRing = { ok: false, checked: false, token: '' };   // the Android app's Firebase ringing (see setRinging)
  const nat = (method, opts) => cap.nativePromise('CherNative', method, opts || {});

  const $ = s => document.querySelector(s);

  // ---------- the app's own language ----------
  // Buttons, labels and notices follow the phone's language (or the one picked in settings). The words come
  // from i18n.js, written ahead of time, so nothing is sent anywhere to translate them.
  // Opened from the QR code a computer shows for scanning with a phone: this page becomes the scanner.
  const SCAN_REQ = location.hash.match(/^#scan=(\d{6})\.([A-Za-z0-9_-]{16,40})$/);
  if (SCAN_REQ) history.replaceState(null, '', location.pathname + location.search);
  const STRINGS = window.CHER_STRINGS || {};
  // One choice, "Your language", sets both the app's words and the language everyone's messages show in.
  const LANG_SAVED = (() => { try { return localStorage.getItem('cher-lang') || ''; } catch (_) { return ''; } })();
  function phoneUi() {
    for (const raw of navigator.languages || [navigator.language || '']) {
      const l = String(raw).toLowerCase();
      if (/^zh-(tw|hk|mo)|^zh-hant/.test(l)) return 'zh-Hant';
      if (/^zh/.test(l)) return 'zh-Hans';
      if (/^fil/.test(l)) return 'tl';
      const b = l.split('-')[0];
      if (b === 'en') return 'en';
      if (STRINGS[b]) return b;
    }
    return 'en';
  }
  const UI = !LANG_SAVED ? phoneUi() : STRINGS[LANG_SAVED] ? LANG_SAVED : 'en';   // Patwa and English: English words
  const DICT = STRINGS[UI] || {};
  const T = (s, ...a) => (DICT[s] || s).replace(/\{(\d)\}/g, (_, i) => a[i] != null ? a[i] : '');
  document.documentElement.lang = UI;
  if (UI === 'ar') document.documentElement.dir = 'rtl';
  function translatePage(root) {
    if (UI === 'en') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
    for (const n of nodes) {
      const p = n.parentNode; if (!p || /^(SCRIPT|STYLE)$/.test(p.nodeName)) continue;
      const key = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (key && DICT[key]) n.nodeValue = n.nodeValue.replace(/\S[\s\S]*\S|\S/, DICT[key]);
    }
    for (const el of root.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) {
      for (const at of ['aria-label', 'title', 'placeholder', 'alt']) { const v = el.getAttribute(at); if (v && DICT[v.trim()]) el.setAttribute(at, DICT[v.trim()]); }
    }
  }
  translatePage(document.body);
  // v97: the age check's fine print is one sentence with two links; translate it whole so the word order is right
  (() => { const k = 'By continuing, you agree to the {0} and {1}. Your date of birth stays on this device.', f = document.getElementById('agefine');
    if (UI === 'en' || !f || !DICT[k]) return; const ls = f.querySelectorAll('a'); if (ls.length !== 2) return;
    const parts = DICT[k].split(/(\{[01]\})/); f.textContent = '';
    for (const x of parts) f.append(x === '{0}' ? ls[0] : x === '{1}' ? ls[1] : document.createTextNode(x)); })();
  if (UI !== 'en') document.title = T('Telegrf');

  // A random key that stays with this install, so a person can block this device (and, later, so the pairing
  // service can stop a device that's been reported). It identifies an install, not a person.
  const DEVICE_KEY = (() => {
    try { let k = localStorage.getItem('cher-dk'); if (!/^[0-9a-f]{32}$/.test(k || '')) { k = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('cher-dk', k); } return k; }
    catch (_) { return [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); }
  })();
  const blocked = new Set((() => { try { return JSON.parse(localStorage.getItem('cher-blocked') || '[]'); } catch (_) { return []; } })());
  const saveBlocked = () => { try { localStorage.setItem('cher-blocked', JSON.stringify([...blocked].slice(-500))); } catch (_) {} };
  // People another member of this call told us about (id -> who and when). Only their automatic group link gets in
  // without asking, never someone typing a code, and the introduction is forgotten when they leave.
  const introduced = new Map();
  let act = null;
  let inbox = null;      // listening on our permanent number (see 'your permanent number')
  let contacts = [];   // Active (going live): { host: true, ... } on the phone going live, { host: false, L, ... } on a viewer's

  // ---------- the owner's controls ----------
  // The website tells every copy of Telegrf which features are switched on (the owner's admin page), and hands out
  // short-lived signed passes: one to ask someone to connect (checked by the other phone) and one to use the
  // relay. Banned devices and networks, and people dialling too often, don't get passes. No messages go there.
  const CTRL = String(CFG.CONTROL_URL || CFG.SITE_URL || (/^https?:/.test(location.origin) ? location.origin : '')).replace(/\/+$/, '');
  const FLAG_DEFAULTS = { connections: true, groups: true, video: true, walkie: true, beep: true, voice: true, photos: true, files: true,
    translation: true, reactions: true, relay: true, requireTicket: true, allowOld: true, maintenance: '', active: true, activeMax: 5, numbers: true, ring: true };
  let flags = Object.assign({}, FLAG_DEFAULTS), flagsOk = false, ctrlKey = null;
  try { Object.assign(flags, JSON.parse(localStorage.getItem('cher-flags') || '{}')); } catch (_) {}
  async function ctrlFetch(path, body, ms = 6000) {
    if (!CTRL) throw new Error('no control');
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(CTRL + path, { method: body ? 'POST' : 'GET', cache: 'no-store', signal: ctl.signal,
        headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
      let j = {}; try { j = await r.json(); } catch (_) {}
      return { ok: r.ok, status: r.status, j };
    } finally { clearTimeout(t); }
  }
  async function loadFlags() {
    try {
      const r = await ctrlFetch('/api/flags');
      if (r.ok) { flags = Object.assign({}, FLAG_DEFAULTS, r.j); flagsOk = true; try { localStorage.setItem('cher-flags', JSON.stringify(r.j)); } catch (_) {} }
    } catch (_) { flagsOk = false; }
    if (typeof applyFlags === 'function') applyFlags();
  }
  async function loadCtrlKey() {
    if (ctrlKey) return ctrlKey;
    let jwk = null;
    try { const r = await ctrlFetch('/api/key'); if (r.ok && r.j.key) { jwk = r.j.key; try { localStorage.setItem('cher-ctrlkey', JSON.stringify(jwk)); } catch (_) {} } } catch (_) {}
    if (!jwk) { try { jwk = JSON.parse(localStorage.getItem('cher-ctrlkey') || 'null'); } catch (_) {} }
    if (!jwk) return null;
    try { ctrlKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']); } catch (_) { ctrlKey = null; }
    return ctrlKey;
  }
  const PASS_ERRORS = {
    blocked: () => T("This device can't start new connections."),
    limited: () => T('Too many connection attempts. Wait a few minutes and try again.'),
    paused: () => T('New connections are paused right now. Try again later.'),
    vpn: () => T('Connections from VPNs and data centers are blocked right now. Turn off your VPN and try again.'),
  };
  // Returns { ticket } when allowed, { refused: message } when the service said no, or {} when it couldn't be reached.
  async function getPass(kind, to) {
    try {
      const r = await ctrlFetch('/api/ticket', { kind, dk: DEVICE_KEY, peer: peer ? peer.id : '', to });
      if (r.ok && r.j.ticket) return { ticket: r.j.ticket };
      // Only a clear "no" from the service stops a connection; anything else (an older website, an outage) doesn't.
      if ([403, 429, 503].includes(r.status) && PASS_ERRORS[r.j.error]) return { refused: PASS_ERRORS[r.j.error](r.j.message) };
    } catch (_) {}
    return {};
  }
  const unb64u = s => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function checkPass(tk, from, to) {
    try {
      if (typeof tk !== 'string' || tk.length > 2000) return null;
      const [body, sig] = tk.split('.'); if (!body || !sig) return null;
      const key = await loadCtrlKey(); if (!key) return null;
      const good = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(sig), new TextEncoder().encode(body));
      if (!good) return null;
      const p = JSON.parse(new TextDecoder().decode(unb64u(body)));
      if (p.k !== 'dial' || p.p !== from || p.to !== to || !(p.e * 1000 > Date.now() - 5 * 60000)) return null;
      return p;
    } catch (_) { return null; }
  }

  let peer = null, myCode = '', wakeLock = null;
  let iceServers = null, iceAt = 0;
  let waiting = [];   // files shared into the Android app, sent once connected

  // ---------- small helpers ----------
  const fmtCode = c => c.slice(0, 3) + ' ' + c.slice(3);
  const digits = s => (s || '').replace(/\D/g, '');
  const uid = () => Math.random().toString(36).slice(2, 10);
  function fmtSize(b) {
    if (b < 1024) return b + ' B';
    const u = ['KB', 'MB', 'GB', 'TB']; let i = -1;
    do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
    return b.toFixed(b < 10 ? 1 : 0) + ' ' + u[i];
  }
  function newCode() { return String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000); }
  let noteTimer = 0, noteMedia = false;
  // Messages close by themselves after a few seconds (warnings a little later), or with a tap.
  // "Working on it…" messages that end in … stay until the next message replaces them. ms: 0 = stay.
  function note(msg, kind, ms) {
    const n = $('#note'); clearTimeout(noteTimer); noteMedia = false;
    if (!msg) { n.hidden = true; return; }
    n.textContent = msg; n.className = 'note' + (kind ? ' ' + kind : ''); n.hidden = false;
    if (ms == null) ms = /…$/.test(msg) ? 0 : (kind === 'warn' || kind === 'err') ? 9000 : 6000;
    if (ms) noteTimer = setTimeout(() => { n.hidden = true; }, ms);
  }
  $('#note').addEventListener('click', () => { clearTimeout(noteTimer); $('#note').hidden = true; });
  // v98: a feature needs a newer Telegrf on the other side: offer to ask them, with the link, in one tap
  function noteUpdate(msg) {
    note(msg, 'warn', 15000);
    if (!inSession || !members().length) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'noteact'; b.textContent = T('Ask them to update');
    b.addEventListener('click', e => {
      e.stopPropagation(); $('#note').hidden = true;
      const keep = box.value; box.value = T('Please update Telegrf to the latest version so we can use everything together: {0}', 'https://telegrf.com');
      sendMessage(); box.value = keep; grow(); box.blur();
    });
    $('#note').append(' ', b);
  }
  function toB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(b) {
    const s = atob(b); const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u.buffer;
  }

  let deviceName = (() => {
    const u = navigator.userAgent;
    if (/iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/iPhone/.test(u)) return 'iPhone';
    if (/Android/.test(u)) return /TV|AFT|BRAVIA|SMART-TV|Chromecast/i.test(u) ? 'Android TV' : (/Mobile/.test(u) ? 'Android phone' : 'Android tablet');
    if (/Windows/.test(u)) return 'Windows PC';
    if (/Macintosh/.test(u)) return 'Mac';
    if (/CrOS/.test(u)) return 'Chromebook';
    if (/Linux/.test(u)) return 'Linux computer';
    return 'device';
  })();

  // ---------- relay (TURN) ----------
  async function fetchIce() {
    const base = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    let list = base;
    if (CFG.RELAY_URL && flags.relay) {
      try {
        const pass = await getPass('relay', '');
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
        const r = await fetch(CFG.RELAY_URL, { cache: 'no-store', signal: ctl.signal, headers: pass.ticket ? { 'X-Telegrf-Pass': pass.ticket } : undefined }); clearTimeout(t);
        const j = await r.json();
        const servers = Array.isArray(j) ? j : j.iceServers;
        if (Array.isArray(servers) && servers.length) {
          list = base.concat(servers.map(s => Object.assign({}, s, { urls: [].concat(s.urls).filter(u => !/:53(\?|$)/.test(u)) })));
        }
      } catch (_) {}
    }
    iceServers = list; iceAt = Date.now();
    if (peer && peer.options) peer.options.config = Object.assign({}, peer.options.config, { iceServers: list });
    return list;
  }
  const hasRelay = () => (iceServers || []).some(s => [].concat(s.urls).some(u => /^turns?:/.test(u)));

  async function routeType(c) {
    try {
      const st = await c.peerConnection.getStats(); let pair = null;
      st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
      if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
      if (!pair) return '';
      const a = st.get(pair.localCandidateId), b = st.get(pair.remoteCandidateId);
      if ((a && a.candidateType === 'relay') || (b && b.candidateType === 'relay')) return 'through relay';
      if (a && a.candidateType === 'host' && b && b.candidateType === 'host') return 'same Wi-Fi';
      return 'over the internet';
    } catch (_) { return ''; }
  }

  // ---------- the people in this call ----------
  // Every other device gets its own "link": its connection, reconnect state, file transfers, walkie-talkie
  // audio, name, photo and language. In a group, every device connects straight to every other one.
  const PING_EVERY = 3000, LIVE_TIMEOUT = 15000, RELINK_DEADLINE = 90000;
  // Someone who went to the background and then went quiet: say so after a while, and stop waiting after a few minutes.
  // (A phone in the background still answers about once a minute; one that was closed or suspended doesn't.)
  const AWAY_T = () => window.__cherAwayTimes || [75000, 4 * 60 * 1000];   // (automated tests use shorter times)
  const links = new Map();      // other device's id -> link
  let inSession = false, sessionStart = 0;
  let colorNext = 0;   // each person's name gets one of five colors (set in app.css for both themes)
  function newLink(id) {
    return { id, conn: null, proto: 2, dialer: false, member: false, gone: false, announce: false,
      dev: 'device', user: '', photo: '', photoIn: null, lang: null, color: colorNext++ % 5,
      relinking: false, relinkStart: 0, relinkTimer: null, relinkAttempt: 0, relinkDeadline: RELINK_DEADLINE,
      afterRelink: false, quietRelink: false, dialTimer: null,
      lastHeard: 0, away: false, graceUntil: 0, startedAt: 0, route: '',
      incoming: null, partials: new Map(), completed: new Set(), queue: [], current: null, sending: false,
      call: null, audio: null, talking: false, talkTimer: null };
  }
  const members = () => [...links.values()].filter(L => L.member && !L.gone);
  const live = L => !!(L && L.conn && L.conn.open && !L.conn._retired && !L.relinking && !L.gone);
  const isGroup = () => members().length > 1;
  // Our own end of a link: the permanent-number listener if they reached us that way, otherwise the usual one.
  const pcFor = L => (L && L.via && !L.via.destroyed ? L.via : peer);
  const myIdFor = L => (pcFor(L) || {}).id || '';
  const nameOf = L => ((L.numOk && contactOf(L.num) && contactOf(L.num).name) || L.user || (L.dev && L.dev !== 'device' ? T(L.dev) : '') || T('The other device'));   // device names arrive in English
  const groupOk = () => members().every(L => L.proto >= 11);
  function sendTo(L, m) { const c = L && L.conn; try { if (c && c.open && !c._retired) c.send(JSON.stringify(m)); } catch (_) {} }
  function sendAll(m, minProto) { for (const L of members()) if (!minProto || L.proto >= minProto) sendTo(L, m); }
  const anyBusy = () => members().some(L => L.sending || L.incoming);

  // ---------- pairing ----------
  // The pairing service is only needed to find the other device by its code. Once two devices are
  // linked, losing it doesn't matter, so Telegrf reconnects quietly and only warns when it blocks pairing.
  let everOpen = false, retryTimer = null, retryDelay = 1500, warnTimer = null, pairingWarn = false, idRetries = 0;
  const linked = () => members().some(L => L.conn && L.conn.open) || inSession;

  function reconnectNow() {
    clearTimeout(retryTimer); retryTimer = null;
    if (!peer || peer.destroyed) { startPeer(); return; }
    if (peer.disconnected) { try { peer.reconnect(); } catch (_) {} }
  }
  function scheduleReconnect() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => { retryTimer = null; reconnectNow(); retryDelay = Math.min(retryDelay * 2, 30000); }, retryDelay);
  }
  function pairingDown() {
    scheduleReconnect();
    clearTimeout(warnTimer);
    warnTimer = setTimeout(() => {
      if (!linked() && peer && !peer.open) { pairingWarn = true; note(T("Can't reach the pairing service. Check that this device is online. Telegrf will keep trying."), 'warn'); }
    }, 8000);
  }

  // ---------- coming back after the page restarts ----------
  // Phones sometimes restart a web page (an iPhone does it when an alert takes over the sound). The call is
  // remembered in this tab for a few minutes, so the page comes back with the same code and reconnects to the
  // same people, and they let it straight back in. Leaving a call on purpose forgets it.
  const SAVED = (() => {
    try {
      const j = JSON.parse(sessionStorage.getItem('cher-sess') || 'null');
      if (j && /^\d{6}$/.test(j.code) && Date.now() - j.at < 4 * 60 * 1000 && Array.isArray(j.peers) && j.peers.length) return j;
    } catch (_) {}
    return null;
  })();
  let keepCode = SAVED ? SAVED.code : null;
  const returning = new Map();   // peer id -> until when they may come back in without asking
  function saveSess() {
    try {
      if (!inSession || (act && act.host)) { sessionStorage.removeItem('cher-sess'); return; }
      const peers = (act ? [act.L] : members()).filter(L => L && !L.gone).map(L => ({ id: L.id, d: L.dialer ? 1 : 0 }));
      if (!peers.length || !myCode) { sessionStorage.removeItem('cher-sess'); return; }
      sessionStorage.setItem('cher-sess', JSON.stringify({ code: myCode, at: Date.now(), peers }));
    } catch (_) {}
  }
  function forgetSess() { try { sessionStorage.removeItem('cher-sess'); } catch (_) {} }
  const isReturning = id => (returning.get(id) || 0) > Date.now();
  function rejoinSaved() {
    const saved = SAVED; if (!saved || saved._done) return;
    saved._done = true;
    for (const p of saved.peers) {
      if (typeof p.id !== 'string' || !p.id.startsWith(PREFIX) || p.id === peer.id) continue;
      returning.set(p.id, Date.now() + 3 * 60 * 1000);
      if (!p.d) continue;                       // they dialled us: they'll redial this same code
      const N = newLink(p.id); N.dialer = true; N.rejoin = true; links.set(p.id, N);
      getPass('dial', p.id).then(pass => {
        if (N.gone || links.get(p.id) !== N || N.member) return;
        N.ticket = pass.ticket || null;
        dial(N, 30000, () => { if (links.get(p.id) === N && !N.member) links.delete(p.id); if (!inSession) note(''); });
      });
    }
    if (!inSession) note(T('Reconnecting to your call…'));
    setTimeout(() => { if (!inSession && $('#note').textContent === T('Reconnecting to your call…')) note(''); }, 35000);
  }

  async function startPeer() {
    if (typeof Peer === 'undefined') { note(T("Telegrf couldn't load. Check your internet connection and reload."), 'warn'); return; }
    if (!linked()) note('');
    if (!iceServers) await fetchIce();
    everOpen = false; idRetries = 0;
    myCode = keepCode || newCode();
    peer = new Peer(PREFIX + myCode, Object.assign({ debug: 0, config: { iceServers } }, CFG.PEER_SERVER || {}));
    peer.on('open', () => {
      everOpen = true; retryDelay = 1500; idRetries = 0;
      clearTimeout(warnTimer);
      if (pairingWarn) { pairingWarn = false; if (!linked()) note(''); }
      showMyCode(); afterPeerOpen();
      if (SAVED && !SAVED._done && myCode === SAVED.code) { keepCode = null; rejoinSaved(); return; }
      keepCode = null;
      const want = digits(location.hash);
      if (!NATIVE && want.length === 6 && want !== myCode) {
        history.replaceState(null, '', location.pathname + location.search);
        $('#theircode').value = fmtCode(want);
        connectTo(want);
      }
    });
    peer.on('connection', c => {
      if (c.metadata && c.metadata.cher === 'scan') { gotScanConn(c); return; }
      const L0 = links.get(c.peer);
      if (L0 && L0.member && !L0.gone) {
        // Someone already in the call redialled us: their old link is dead even if ours still looks open.
        const old = L0.conn;
        if (!L0.relinking) {
          L0.relinking = true; L0.relinkStart = Date.now(); L0.relinkDeadline = RELINK_DEADLINE;
          suspendTransfers(L0); remoteTalking(L0, false); endCall(L0); showPeer(); setComposer();
          // The connection library sometimes sends its request twice right at the start; swap quietly.
          L0.quietRelink = Date.now() - L0.startedAt < 5000;
        }
        if (old && old !== c) { old._retired = true; try { old.close(); } catch (_) {} }
        clearTimeout(L0.relinkTimer); L0.relinkTimer = setTimeout(() => giveUp(L0), L0.relinkDeadline);
        setupConn(L0, c);
        return;
      }
      // A new person. Turn them away if the call is full, or if someone here has an older Telegrf without groups.
      const full = act ? (!act.host || actWatching() >= ACT_MAX()) : (members().length >= MAX_PEOPLE - 1 || (inSession && !groupOk()));
      if (full) {
        c.on('open', () => { c.send(JSON.stringify(act && act.host ? { t: 'busy', full: 1, act: 1 } : act ? { t: 'busy' } : { t: 'busy', full: 1 })); setTimeout(() => c.close(), 400); });
        return;
      }
      // We're both dialling each other at the same moment: keep the link started by the smaller id.
      if (L0 && !L0.gone && !L0.member && L0.conn && !L0.conn._retired && L0.dialer && (c.provider || peer).id < c.peer) {
        c.on('open', () => setTimeout(() => c.close(), 200));
        return;
      }
      if (L0 && !L0.member) { clearTimeout(L0.dialTimer); if (L0.conn) { L0.conn._retired = true; try { L0.conn.close(); } catch (_) {} } }
      const L = (L0 && !L0.gone) ? L0 : newLink(c.peer);
      L.dialer = false; links.set(c.peer, L);
      if (!inSession) note(T('Another device is connecting…'));
      setupConn(L, c);
    });
    peer.on('call', call => {
      // The walkie-talkie audio link (or a video call): accept it only from someone in this call.
      const L = links.get(call.peer);
      // A live stream's picture can arrive a moment before the "come in" message: wait briefly for it.
      if (call.metadata && call.metadata.cher === 'active' && L && L.actHost && !L.gone && !L.member) {
        let n = 0; const t = setInterval(() => {
          if (L.member && act && !act.host) { clearInterval(t); gotActCall(L, call); }
          else if (++n > 30 || L.gone) { clearInterval(t); try { call.close(); } catch (_) {} }
        }, 100);
        return;
      }
      if (!L || !L.member || L.gone) { try { call.close(); } catch (_) {} return; }
      if (call.metadata && call.metadata.cher === 'active') { gotActCall(L, call); return; }
      if (call.metadata && call.metadata.cher === 'watch') { gotWatchCall(L, call); return; }
      if (act) { try { call.close(); } catch (_) {} return; }
      if (call.metadata && call.metadata.cher === 'video') { gotVideoCall(L, call); return; }
      if (L.call && L.call !== call) { const old = L.call; L.call = null; try { old.close(); } catch (_) {} }
      call.answer(silentStream());
      setupCall(L, call);
    });
    peer.on('error', e => {
      if (e.type === 'peer-unavailable' && String(e.message || '').includes(PREFIX + 'r')) { if (knockWait && String(e.message).includes(knockWait.door)) knockWait.fail(); return; }   // an empty room's doorbell
      if (e.type === 'peer-unavailable' && ringing && ringing.L && !ringing.L.member && String(e.message || '').includes(ringing.L.id)) {
        const L = ringing.L; clearTimeout(L.dialTimer); if (L.conn) { L.conn._retired = true; try { L.conn.close(); } catch (_) {} } dropLink(L); ringByPush(); return;
      }
      if (e.type === 'unavailable-id') {
        // Coming back after a restart: the service may still be holding our old code for a few seconds.
        if (keepCode && idRetries < 8) { idRetries++; const n = idRetries; setTimeout(() => { if (keepCode) { try { peer.destroy(); } catch (_) {} startPeer().then(() => { idRetries = n; }); } }, 1500); return; }
        if (keepCode) { keepCode = null; if (SAVED) SAVED._done = true; }
        // On a reconnect the service may still remember this code for a few seconds; wait and retry.
        if (everOpen && (linked() || idRetries < 4)) { idRetries++; scheduleReconnect(); return; }
        if (!linked()) { peer.destroy(); startPeer(); }
        else scheduleReconnect();
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(e.type)) { pairingDown(); return; }
      if (linked()) return;   // nothing else matters while devices are linked
      setConnecting(false);
      if (e.type === 'peer-unavailable') note(T('No device is waiting with that code. Check the number on the other screen and try again.'), 'warn');
      else if (e.type === 'browser-incompatible') note(T('This browser cannot send files directly. Try Chrome, Safari, Edge or Firefox.'), 'warn');
      else note(T('Connection problem ({0}). Try again.', e.type), 'warn');
    });
    peer.on('disconnected', () => pairingDown());
  }

  function shareLink() {
    if (CFG.SITE_URL) return CFG.SITE_URL.replace(/\/+$/, '') + '/#' + myCode;
    if (!NATIVE && /^https?:$/.test(location.protocol)) return location.origin + location.pathname + '#' + myCode;
    return '';
  }

  function showMyCode() {
    for (const sel of ['#mycode', '#mycode2']) { const el = $(sel); if (el) { el.textContent = fmtCode(myCode); el.classList.remove('wait'); } }
    const link = shareLink();
    if (link && typeof QRCode !== 'undefined') {
      for (const sel of ['#qr', '#qr2']) {
        const box = $(sel); if (!box) continue;
        box.innerHTML = ''; box.hidden = false;
        new QRCode(box, { text: link, width: 264, height: 264, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
      }
      $('#pairhint').textContent = T('Share this code, or let them scan the square with their camera. Works on any Wi‑Fi or mobile data.');
      for (const sel of ['#copylink', '#copylink2']) {
        const btn = $(sel); if (!btn) continue;
        btn.hidden = false;
        btn.onclick = async () => {
          try { await navigator.clipboard.writeText(link); btn.textContent = T('Link copied'); }
          catch (_) { btn.textContent = link; }
          setTimeout(() => { btn.textContent = T('Copy invite link'); }, 2500);
        };
      }
    }
  }

  function setConnecting(on) {
    const b = $('#connect'); b.disabled = on; b.textContent = on ? T('Connecting…') : T('Connect');
  }

  async function connectTo(code, opts) {
    if (!peer || !peer.open) { reconnectNow(); note(T('Reconnecting to the pairing service. Try again in a few seconds.')); return; }
    if (code === myCode) { note(T("That's this device's own code. Type the code shown on the other device."), 'warn'); return; }
    const id = PREFIX + code, L0 = links.get(id);
    if (L0 && L0.member && !L0.gone) { note(T('That device is already in this call.')); return; }
    if (L0) { clearTimeout(L0.dialTimer); if (L0.conn) { L0.conn._retired = true; try { L0.conn.close(); } catch (_) {} } links.delete(id); }
    if (!flags.connections) { note(T('New connections are paused right now. Try again later.'), 'warn'); return; }
    note(''); setConnecting(true);
    const pass = await getPass('dial', id);
    if (pass.refused) { setConnecting(false); note(pass.refused, 'warn'); return; }
    const L = newLink(id); L.dialer = true; L.ticket = pass.ticket || null; links.set(id, L);
    if (opts && opts.ringToken) L.ringToken = opts.ringToken;
    if (opts && opts.room) L.roomTk = await roomProof(opts.room.id, peer.id);
    dial(L, 30000, () => { if (links.get(id) === L && !L.member) links.delete(id); linkFailed(); });
  }

  async function dial(L, timeout, onFail) {
    if (Date.now() - iceAt > 6 * 3600 * 1000) await fetchIce();
    if (L.gone) return;
    const c = peer.connect(L.id, { reliable: true, serialization: 'raw' });
    c._onFail = onFail;
    setupConn(L, c);
    clearTimeout(L.dialTimer);
    L.dialTimer = setTimeout(() => {
      if (c.open || L.conn !== c || c._retired) return;
      c._retired = true; try { c.close(); } catch (_) {}
      onFail();
    }, timeout);
  }

  function linkFailed() {
    setConnecting(false);
    if (inSession) return;
    note(hasRelay()
      ? T("Couldn't link the two devices. Make sure Telegrf is open on both, then try again.")
      : T("The two devices found each other but their networks blocked the link. Put both on the same Wi-Fi network (not a guest network) and try again."), 'warn');
  }

  function showPeer() {
    const dot = $('.peer .dot'), ms = members();
    const relinkingAll = ms.length && ms.every(L => L.relinking);
    dot.classList.toggle('wait', !!(relinkingAll || ms.some(L => L.relinking)));
    if (relinkingAll) $('#peername').textContent = T('Reconnecting…');
    else if (ms.length > 1 || curRoom) {
      const back = ms.filter(L => L.relinking).length;
      $('#peername').textContent = (curRoom ? curRoom.name + ' · ' + T('{0} people', ms.length + 1) : T('Group · {0} people', ms.length + 1)) + (back ? ' · ' + T('reconnecting {0}', back) : '');
    } else {
      const L = ms[0];
      $('#peername').textContent = L && L.quiet ? T("{0} isn't responding", nameOf(L)) : L && L.away ? T('{0} stepped away', nameOf(L)) : T('Connected') + (L && L.route ? ' · ' + T(L.route) : '');
      dot.classList.toggle('wait', !!(L && (L.away || L.quiet || L.relinking)));
    }
    fitPill(); renderStage(); updateAddPeople();
  }
  // The status at the top: use the full width between the buttons; long wording gets a slightly smaller size, then a
  // second line, so it's never cut off.
  function fitPill() {
    const n = $('#peername'); if (!n || !document.body.classList.contains('live')) { if (n) n.style.fontSize = ''; return; }
    for (const fs of [14, 13, 12]) {
      n.style.fontSize = fs + 'px';
      if (n.getBoundingClientRect().height <= fs * 1.25 * 1.4) break;   // fits on one line
    }
  }
  addEventListener('resize', () => fitPill());

  function setupConn(L, c) {
    L.conn = c; L.proto = 2;
    L.via = c.provider && c.provider !== peer && c.provider === inbox ? inbox : null;   // they reached us on our permanent number
    c.on('open', () => {
      if (L.conn !== c || c._retired || L.gone) return;
      c._wasOpen = true; clearTimeout(L.dialTimer); if (!inSession) setConnecting(false);
      // v120: reconnecting to someone we haven't heard from in minutes (one of us was asleep): the call is over, don't reopen it
      if (L.member && !act && L.lastHeard && Date.now() - L.lastHeard > STALE_T()) { L.lastHeard = 1; staleCheck(); return; }
      L.lastHeard = Date.now(); L.away = false;
      const resumed = L.member;
      // Say hello, and keep saying it until the other side confirms: a message sent the instant a link
      // opens is occasionally dropped by the browser on the other end.
      c._sendHello = () => { try { if (c.open && !c._retired) c.send(JSON.stringify({ t: 'hello', name: deviceName, v: PROTO, got: !!c._gotHello, lang: writeLang(), user: myName.trim(), biz: bizPayload(), dk: DEVICE_KEY, mesh: L.mesh ? 1 : undefined, tk: L.dialer ? L.ticket : undefined, act: actHello(), ring: L.ringToken || undefined, room: L.dialer ? L.roomTk : undefined, rl: resumed ? 1 : undefined, in: L.member || L.rejoin || isReturning(L.id) ? 1 : undefined })); } catch (_) {} };
      c._sendHello(); sendNumId(L);
      let tries = 0;
      const helloTimer = setInterval(() => {
        if ((c._gotHello && c._heardBack) || !c.open || c._retired || ++tries > 25) { clearInterval(helloTimer); return; }
        c._sendHello();
      }, 600);
      if (resumed) c._resume = true;                     // v95: finished when their hello says they're still in this call with us
      else if (L.dialer) { L.awaitAccept = true; }      // join once they accept (or right away with an older Telegrf)
      else L.gated = true;                               // decide once their hello says who they are
      setTimeout(async () => { const r = await routeType(c); if (r && L.conn === c) { L.route = r; showPeer(); } }, 800);
    });
    c.on('data', d => { if (window.__cherDeaf) return; if (L.conn === c && !c._retired && !L.gone) { L.lastHeard = Date.now(); if (L.quiet) { L.quiet = false; showPeer(); } onData(L, d); } });
    c.on('close', () => {
      if (L.conn !== c || c._retired || L.gone) return;
      if (!c._wasOpen) {                        // a connection attempt that never opened
        c._retired = true; L.conn = null;
        if (L.relinking) scheduleRelink(L); else if (c._onFail) c._onFail();
        return;
      }
      if (c._bye) { removeLink(L); return; }
      if (!L.member) { gateGone(L, true); return; }   // they left (or were turned away) before joining
      linkLost(L, c);
    });
    c.on('error', () => {});
    c.on('iceStateChanged', s => {
      if (L.conn !== c || c._retired || L.gone) return;
      if (s === 'checking' && !c.open && !L.relinking && !inSession) note(T('Found the other device. Linking up…'));
      if (s === 'failed') {
        if (c._wasOpen) { linkLost(L, c); return; }
        c._retired = true; try { c.close(); } catch (_) {} L.conn = null;
        if (L.relinking) scheduleRelink(L); else if (c._onFail) c._onFail();
      }
    });
  }

  // ---------- letting people in ----------
  // Nobody joins until the person they're connecting to taps Accept. People already in a call introduce
  // newcomers to each other (the roster), so the rest of the group connects without more questions.
  // A blocked device is turned away quietly. Older versions of Telegrf that don't ask are let in as before.
  const askQueue = [];
  let asking = null;
  function afterJoinHello(L) {
    const c = L.conn; if (!c) return;
    if (c._afterDone) { showPeer(); setComposer(); setTalkUI(); return; }
    c._afterDone = true;
    if (L.proto >= 9 && myPhoto && !c._photoSent) { sendPhoto(L); c._photoSent = true; }
    if (act) { if (act.host) actWelcome(L); else renderActive(); return; }
    if (L.announce) { L.announce = false; sysLine(T('{0} joined the call.', nameOf(L)), true); }
    showPeer(); setComposer();
    if (L.afterRelink) resumeAfterRelink(L); else { pump(L); startCall(L); }
    sendRoster(); setTalkUI(); docJoin(L); try { if (window.TelegrfGames && L.proto >= GAME_PROTO) TelegrfGames.joined(L.id); } catch (_) {} if (!L.afterRelink) recPeopleChanged(L, true); try { classJoin(L); } catch (_) {}
  }
  function gateHello(L) {
    if (L.dialer && L.actHost && inSession) {        // they're live, but we're already in a call
      sendTo(L, { t: 'bye' }); if (L.conn) L.conn._bye = true; dropLink(L);
      note(T('Leave this call first to watch a Showtime stream.'), 'warn'); return;
    }
    if (!L.dialer && act) {
      // Someone came to watch: no question to answer, but the usual checks still apply.
      if (!act.host || (L.dk && blocked.has(L.dk))) { declineIncoming(L); return; }
      checkIncoming(L).then(ok => {
        if (L.gone || L.member || !act || !act.host) return;
        if (!ok || L.proto < 15) { declineIncoming(L); return; }
        if (actWatching() >= ACT_MAX()) { sendTo(L, { t: 'busy', full: 1, act: 1 }); setTimeout(() => dropLink(L), 400); return; }
        if (act.ask) { askQueue.push(L); nextAsk(); } else actAdmit(L);
      });
      return;
    }
    if (L.dialer) {
      if (L.callNum) {                         // ringing a number: make sure it's really their phone
        setRingStatus(T('Ringing…'));
        clearTimeout(L.idTimer); L.idTimer = setTimeout(() => { if (!L.gone && !L.member && !(L.numOk && L.num === L.callNum)) notReallyThem(L); }, 6000);
        if (L.proto < 15) { notReallyThem(L); return; }   // numbers need a Telegrf that can prove them
      }
      if (L.proto < 14) { L.awaitAccept = false; joinLink(L); afterJoinHello(L); return; }
      if (!inSession && !L.callNum) { note(T('Waiting for {0} to accept…', nameOf(L))); setConnecting(true); }
      clearTimeout(L.acceptTimer);
      L.acceptTimer = setTimeout(() => {
        if (!L.awaitAccept || L.member || L.gone) return;
        dropLink(L); setConnecting(false);
        if (!inSession) note(T("No answer. They may have stepped away. Try again in a moment."), 'warn');
      }, 75000);
      return;
    }
    // v95: someone reconnecting on their own to a call we already left (their phone never heard us hang up): tell them it's over
    if (!L.dialer && L.rlHello && !isReturning(L.id)) { sendTo(L, { t: 'bye' }); if (L.conn) L.conn._bye = true; setTimeout(() => { if (!L.member) dropLink(L); }, 400); if (!inSession) note(''); return; }
    if (!L.dialer && ringAnswer(L)) { acceptIncoming(L); return; }   // the person we rang, calling back
    if (!L.dialer && L.via && !L.numOk && !L._numWaited) {          // reached on our number: see who it is first
      L._numWaited = true; waitNum(L, 2500).then(() => { if (!L.gone && !L.member) gateHello(L); }); return;
    }
    if (!L.dialer && L.num && blockedNums.has(L.num)) { declineIncoming(L); return; }
    if (!L.dialer && L.via && ringPolicy() === 'contacts' && !contactOf(L.num)) { declineIncoming(L); return; }
    if (L.dk && blocked.has(L.dk)) { declineIncoming(L); return; }
    if (isReturning(L.id)) { returning.delete(L.id); acceptIncoming(L); return; }   // back after our page restarted
    if (!L.dialer && L.roomHello && curRoom && !L._roomChecked) {                    // a friend opening our room
      L._roomChecked = true;
      roomProof(curRoom.id, L.id).then(want => { if (L.gone || L.member) return; if (want === L.roomHello) acceptIncoming(L); else gateHello(L); }); return;
    }
    checkIncoming(L).then(ok => {
      if (L.gone || L.member) return;
      if (!ok) { declineIncoming(L); return; }
      decideIncoming(L);
    });
  }
  // Is this person allowed to ask? Newer apps carry a pass from the website; older ones are let in if the
  // owner allows older versions. If the website can't be reached at all, people aren't locked out.
  async function checkIncoming(L) {
    if (!flags.connections && flagsOk) return false;
    if (L.proto < 14) return !!flags.allowOld;
    const p = L.helloTk ? await checkPass(L.helloTk, L.id, myIdFor(L)) : null;
    if (p) { if (p.dk && L.dk && p.dk !== L.dk) return false; L.vpn = !!p.v; return true; }
    return !flags.requireTicket || !flagsOk || !(await loadCtrlKey());
  }
  function decideIncoming(L) {
    let waited = 0;
    const decide = () => {
      if (L.gone || L.member || !L.conn) return;
      const intro = introduced.get(L.id), by = intro && links.get(intro.by);
      if (inSession && L.meshHello && intro && by && by.member && !by.gone && Date.now() - intro.at < 120000) { acceptIncoming(L); return; }
      // Someone in this call may be about to introduce them; give that a moment before asking.
      if (inSession && L.meshHello && waited < 6000 && members().length) { waited += 250; setTimeout(decide, 250); return; }
      if (waitOn() && inSession && members().length && !L.meshHello) { joinWait(L); return; }   // business waiting room
      askQueue.push(L); nextAsk();
    };
    decide();
  }
  function acceptIncoming(L) {
    if (L.gone || L.member) return;
    if (act && act.host) { actAdmit(L); return; }
    L.gated = false; clearTimeout(L.askTimer);
    if (members().length >= MAX_PEOPLE - 1 || (!flags.groups && members().length >= 1)) { sendTo(L, { t: 'busy', full: 1 }); setTimeout(() => dropLink(L), 400); return; }
    sendTo(L, { t: 'accept' });
    joinLink(L); afterJoinHello(L);
  }
  function declineIncoming(L) {
    clearTimeout(L.askTimer);
    // A blocked device hears the same as a decline.
    if (!L.gone) { sendTo(L, { t: 'busy', declined: 1 }); setTimeout(() => { if (!L.member && !L.gone) dropLink(L); }, 400); }
  }
  function gateGone(L, closed) {
    clearTimeout(L.acceptTimer); clearTimeout(L.askTimer);
    const i = askQueue.indexOf(L); if (i >= 0) askQueue.splice(i, 1); leaveWait(L);
    if (asking === L) { asking = null; $('#asksheet').hidden = true; nextAsk(); }
    if (!L.gone) dropLink(L);
    if (closed && L.dialer && !inSession) { setConnecting(false); note(T("They didn't accept. You can ask them to try again."), 'warn'); }
  }
  function nextAsk() {
    if (asking && !asking.gone && !asking.member) return;
    asking = null;
    while (askQueue.length && (askQueue[0].gone || askQueue[0].member)) askQueue.shift();
    const L = askQueue.shift(); if (!L) { $('#asksheet').hidden = true; stopRingTone(); askAlert(false); return; }
    asking = L;
    if (window.__cherAutoAccept) { setTimeout(() => { if (asking === L) answerAsk(true); }, 50); return; }   // automated tests only
    renderAsk(L); if (!inSession) note('');
    $('#asksheet').hidden = false; $('#askyes').focus();
    if (L.via) startRingTone(); else { buzz([60, 40, 60]); playSound(TEXT_SOUND, vol('ring')); }
    notifyNew();
    if (document.hidden) askAlert(true);
    L.askTimer = setTimeout(() => { if (asking === L) answerAsk(false); }, 60000);
  }
  // Telegrf is in the background when someone calls or asks to connect: put up a notification with Answer and Decline.
  // In the Android app it's a real call alert (also on the lock screen); in a browser it's a normal notification.
  let askAlertOn = false;
  async function askAlert(on) {
    if (!on && !askAlertOn) return;
    askAlertOn = on;
    const L = asking;
    const title = L ? $('#askh').textContent : '', text = L ? ($('#askdev').textContent || T('Open Telegrf to answer.')) : '';
    if (NATIVE) { nat('callAlert', on && L ? { show: true, title, text, answer: T('Answer'), decline: T('Decline') } : { show: false }).catch(() => {}); return; }
    try {
      const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration(); if (!reg) return;
      for (const n of await reg.getNotifications({ tag: 'ask' })) n.close();
      if (on && L && window.Notification && Notification.permission === 'granted')
        await reg.showNotification(title, { body: text, tag: 'ask', renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 200, 400], icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
          data: { t: 'ask' }, actions: [{ action: 'answer', title: T('Answer') }, { action: 'decline', title: T('Decline') }] });
    } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && asking && !$('#asksheet').hidden) askAlert(true); else if (!document.hidden) askAlert(false); });
  function renderAsk(L) {
    $('#askh').textContent = L.via && !inSession && !act ? T('{0} is calling', nameOf(L)) : act && act.host ? T('{0} wants to watch', nameOf(L)) : inSession ? T('{0} wants to join this call', nameOf(L)) : T('{0} wants to connect', nameOf(L));
    $('#askdev').textContent = L.numOk ? fmtNum(L.num) + (contactOf(L.num) ? '' : ' · ' + T('Not in your contacts')) : L.user && L.dev && L.dev !== 'device' ? T(L.dev) : '';
    $('#askvpn').hidden = !L.vpn;
    const av = $('#askav'); av.textContent = '';
    if (L.photo) { const im = document.createElement('img'); im.src = L.photo; im.alt = ''; av.append(im); } else av.textContent = initialsOf(L.user) || '?';
  }
  function answerAsk(yes, block) {
    // Locked: answering needs the code (or fingerprint) first.
    if (yes && window.TelegrfLock && TelegrfLock.locked) { TelegrfLock.whenUnlocked(() => { if (asking) answerAsk(true); }); return; }
    const L = asking; asking = null; $('#asksheet').hidden = true; stopRingTone(); askAlert(false);
    if (L) {
      if (block && L.dk) { blocked.add(L.dk); saveBlocked(); syncNumber(); }
      if (block && L.numOk) blockNumber(L.num);
      if (yes) acceptIncoming(L); else declineIncoming(L, !!block);
    }
    nextAsk();
  }
  $('#askyes').addEventListener('click', () => answerAsk(true));
  $('#askno').addEventListener('click', () => answerAsk(false));
  $('#askblock').addEventListener('click', () => answerAsk(false, true));

  // ---------- joining, heartbeat and automatic reconnect ----------
  // Every device sends a small "ping" every few seconds. If one side hears nothing from someone for 15 seconds
  // while it is on screen, that link is treated as dead (even if the browser still calls it "open"), and the
  // device that dialled redials. Files pick up where they stopped; unsent messages are resent.
  function joinLink(L) {
    setTimeout(saveSess, 0);
    if (ringing && (ringing.L === L || ringAnswer(L))) endRinging('', '', true);
    if (act || (L.actHost && L.dialer && !inSession)) {
      L.member = true; L.startedAt = Date.now(); L.announce = false;
      if (!act) startWatching(L);
      return;
    }
    L.member = true; L.startedAt = Date.now(); L.announce = inSession;
    doorSound(true);
    if (!inSession) { try { greeted.clear(); } catch (_) {} }
    try { bizGreetSoon(L); setTimeout(() => showCtNote(L), 1200); } catch (_) {}
    if (!inSession) {
      inSession = true; sessionStart = Date.now();
      try { setFlag('cher-connected'); askNameSoon(); } catch (_) {}
      seenMsgs.clear();
      note('');
      chatReset();
      $('#pair').hidden = true; $('#session').hidden = false; $('#leavewrap').hidden = false; setLive(true); requestAnimationFrame(fitCall);
      buzz(40); if (curRoom) renderRoomBar();
      if (waiting.length) { const w = waiting; waiting = []; renderWaiting(); setTimeout(() => enqueue(w, [L]), 300); }
    }
    showPeer(); setComposer();
    if (L.bizPending) { const b = L.bizPending; L.bizPending = null; setTimeout(() => { gotBiz(L, b); renderStage(); }, 0); }
    renderWait();
  }

  // Tell everyone who else is in the call, so a newcomer and the others connect to each other directly.
  function sendRoster() {
    if (!groupOk() || act) return;
    const ms = members().filter(live);
    for (const M of ms) sendTo(M, { t: 'roster', ids: ms.filter(x => x !== M).map(x => x.id) });
  }
  function gotRoster(L, m) {
    if (act) return;
    if (!Array.isArray(m.ids) || !peer || !peer.open) return;
    for (const id of m.ids) {
      if (typeof id !== 'string' || !id.startsWith(PREFIX) || id === peer.id) continue;
      if (L.member) introduced.set(id, { by: L.id, at: Date.now() });
      const known = links.get(id);
      if (known && !known.gone) continue;
      if (members().length >= MAX_PEOPLE - 1) break;
      // Both sides hear about each other; only the one with the smaller id dials, so there's one link.
      if (peer.id > id) continue;
      const N = newLink(id); N.dialer = true; N.mesh = true; links.set(id, N);
      getPass('dial', id).then(pass => {
        if (N.gone || links.get(id) !== N) return;
        N.ticket = pass.ticket || null;
        dial(N, 30000, () => { if (links.get(id) === N && !N.member) links.delete(id); });
      });
    }
  }

  function linkLost(L, c) {
    if (L.conn !== c || L.relinking || L.gone) return;
    if (L.proto < 5) { removeLink(L); return; }   // older Telegrf on the other side: old behaviour
    L.relinking = true; L.relinkStart = Date.now(); L.relinkAttempt = 0;
    // If the other phone had gone to the background, give it longer to come back.
    L.relinkDeadline = L.softGone ? 25000 : act && act.host ? 30000 : L.away ? 10 * 60 * 1000 : RELINK_DEADLINE;
    suspendTransfers(L);
    c._retired = true; try { c.close(); } catch (_) {}
    remoteTalking(L, false); endCall(L);
    showPeer(); setComposer(); hideTyping();
    if (isGroup()) sysLine(L.away ? T('{0} went to the background. Waiting for them to come back…', nameOf(L)) : T('Lost the connection to {0}. Reconnecting…', nameOf(L)), true);
    else sysLine(L.away ? T('The other device went to the background. Waiting for it to come back…') : T('Connection lost. Reconnecting…'), true);
    clearTimeout(L.relinkTimer);
    if (L.dialer) scheduleRelink(L);
    else L.relinkTimer = setTimeout(() => giveUp(L), L.relinkDeadline);
  }

  function scheduleRelink(L) {
    clearTimeout(L.relinkTimer);
    if (!L.relinking || L.gone) return;
    if (Date.now() - L.relinkStart > L.relinkDeadline) { giveUp(L); return; }
    const delay = L.relinkAttempt === 0 ? 300 : Math.min(1000 * 2 ** (L.relinkAttempt - 1), 8000);
    L.relinkAttempt++;
    L.relinkTimer = setTimeout(() => {
      if (!L.relinking || L.gone) return;
      if (!peer || !peer.open) { reconnectNow(); scheduleRelink(L); return; }
      dial(L, 12000, () => { L.conn = null; scheduleRelink(L); });
    }, delay);
  }

  // Sent after hello on a relinked connection: a phone that restarted is waiting for it.
  function sendLater(c, m) { setTimeout(() => { try { if (c.open && !c._retired) c.send(JSON.stringify(m)); } catch (_) {} }, 150); }
  function relinkDone(L) {
    L.softGone = false;
    L.relinking = false; clearTimeout(L.relinkTimer); L.relinkAttempt = 0;
    L.afterRelink = true;
    if (act) { renderActive(); return; }
    $('#pair').hidden = true; $('#session').hidden = false; $('#leavewrap').hidden = false; setLive(true); requestAnimationFrame(fitCall);
    showPeer(); setComposer();
    if (!L.quietRelink) sysLine(isGroup() ? T('{0} reconnected.', nameOf(L)) : T('Reconnected.'), true);
    L.quietRelink = false;
  }

  function giveUp(L) {
    if (members().length <= 1) finishSession(T('Lost the connection to the other device. Connect again to continue.'));
    else removeLink(L, T('Lost the connection to {0}.', nameOf(L)));
  }

  // Called once the other device has said hello on a fresh link after a reconnect.
  function resumeAfterRelink(L) {
    L.afterRelink = false;
    if (act) { if (act.host) actCall(L); return; }
    for (const [id, p] of pending) if (p.waiting.has(L.id)) sendTo(L, { t: 'msg', id, text: p.text, lang: writeLang(), re: p.re });
    pump(L);
    startCall(L);
  }

  // Clean up one person's link: their transfers stop, their tile goes away.
  function dropLink(L, why) {
    L.gone = true; L.relinking = false; introduced.delete(L.id);
    clearTimeout(L.relinkTimer); clearTimeout(L.dialTimer); clearTimeout(L.talkTimer);
    const c = L.conn; L.conn = null;
    if (c) { c._retired = true; try { c.close(); } catch (_) {} }
    if (L.incoming) { abortInc(L.incoming, why || T('Stopped. Connect again and resend.')); L.incoming = null; }
    dropPartials(L);
    if (L.current) { failRow(L.current.row, why); L.current.aborted = true; if (L.current.wake) L.current.wake(); L.current = null; }
    L.queue.splice(0).forEach(j => failRow(j.row, j.paused ? T('Paused file not sent. Connect again and resend.') : why));
    remoteTalking(L, false); endCall(L);
    if (L.audio) { L.audio.srcObject = null; L.audio.remove(); L.audio = null; }
    for (const p of pending.values()) p.waiting.delete(L.id);
    if (links.get(L.id) === L) links.delete(L.id);   // a newer link to the same person may already be here
  }
  function removeLink(L, msg) {
    if (L.gone) return;
    const wasMember = L.member, name = nameOf(L);
    if (act && wasMember) {
      dropLink(L);
      if (act.host) { actSys(T('{0} left', name), true); actLeft(L); } else actEnded();
      return;
    }
    if (wasMember) doorSound(false);
    if (members().length <= 1 && wasMember) {
      const lost = [...pending.values()].some(p => p.waiting.has(L.id));
      finishSession((msg || T('The other device disconnected.')) + (lost ? ' ' + T('Your last message was not delivered.') : ''), lost ? 'warn' : undefined); return;
    }
    dropLink(L, T('Stopped: {0} left the call.', name));
    if (!wasMember) return;
    sysLine(msg || T('{0} left the call.', name), true);
    docLeft(L); recPeopleChanged(L, false); classLeft(L); helpLeft(L); pvLeft(L); try { if (window.TelegrfGames) TelegrfGames.left(L.id); } catch (_) {}
    for (const [id, p] of pending) {
      if (p.waiting.has(L.id)) { p.waiting.delete(L.id); p.missed = (p.missed || []).concat(name); }
      if (!p.waiting.size) { p.meta.textContent = p.missed ? T('Not delivered to {0}', p.missed.join(', ')) : T('Delivered'); p.meta.classList.remove('slow'); p.meta.classList.add(p.missed ? 'fail' : 'done'); pending.delete(id); }
    }
    showPeer(); setComposer(); setTalkUI(); sendRoster();
    if (curRoom && !roomPeer) setTimeout(keepDoor, 300 + Math.random() * 1500);   // the doorbell may have left with them
  }

  function finishSession(msg, kind) {
    if (!act) noteForSaving();
    actStop(); forgetSess(); returning.clear();
    for (const L of [...links.values()]) if (!inWait(L)) dropLink(L);
    for (const [k, L] of [...links]) if (!inWait(L)) links.delete(k);
    inSession = false; stopTalk(); try { docsReset(); } catch (_) {} try { recCallEnded(); } catch (_) {} try { if (cls) classSet(false); } catch (_) {} try { if (help) helpEnd(false); } catch (_) {} try { if (pv) pvClose(false); } catch (_) {} try { if (window.TelegrfGames) TelegrfGames.reset(); } catch (_) {}
    if (waitQ.length) setTimeout(waitNext, 700);   // business: the next person in line
    setConnecting(false); awake(false); chatClosed();
    $('#session').hidden = true; $('#pair').hidden = false; $('#leavewrap').hidden = true; introduced.clear(); setLive(false);
    closeSheets();
    $('#stage').classList.remove('talking', 'beeped'); renderMe(); renderStage();
    $('#theircode').value = '';
    note(msg || T('Disconnected. Files you received are listed below.'), kind);
    offerSave();
    if (curRoom) { renderRoomBar(); keepDoor(); }   // still in the room: wait for friends
    releaseCamera();
  }

  function disconnectByUser(msg) {
    doorSound(false); if (curRoom) leaveRoom();
    for (const L of members()) {
      const c = L.conn;
      if (c && c.open) { sendTo(L, { t: 'bye' }); c._retired = true; setTimeout(() => { try { c.close(); } catch (_) {} }, 600); }
    }
    finishSession(msg || T('Disconnected. Files you received are listed below.'));
  }

  // v120: a call nobody could reach for minutes is over. A computer that slept, or a page the phone froze, wakes up still
  // showing the call; and a page on a locked or hidden screen never noticed the other person was gone. Either way it
  // used to reconnect when one side came back, reopening a call the other person had long walked away from.
  const STALE_T = () => AWAY_T()[1] + 30000;
  let lastTick = Date.now();   // a long gap between ticks means this device was asleep
  function staleCheck() {
    if (!inSession || act) return false;
    const now = Date.now(), ms = members();
    const gone = ms.filter(L => now - (L.lastHeard || 0) > STALE_T()); if (!gone.length) return false;
    for (const L of gone) { const c = L.conn; if (c && c.open) { try { c.send(JSON.stringify({ t: 'bye' })); } catch (_) {} c._retired = true; setTimeout(() => { try { c.close(); } catch (_) {} }, 400); } }
    const slept = now - lastTick > 120000; lastTick = now;
    if (gone.length >= members().length) { finishSession(slept ? T('The call ended while this device was asleep or away.') : gone.length === 1 ? T("{0} didn't come back. They may have closed Telegrf.", nameOf(gone[0])) : T('Lost the connection to the other device. Connect again to continue.')); return true; }
    for (const L of gone) removeLink(L, T("{0} didn't come back. They may have closed Telegrf.", nameOf(L)));
    return false;
  }
  for (const ev of ['pageshow', 'focus', 'online']) window.addEventListener(ev, () => staleCheck());
  document.addEventListener('resume', () => staleCheck());
  setInterval(() => {
    const now = Date.now();
    if (staleCheck()) return; lastTick = now;
    if (inSession) saveSess();
    for (const L of members()) {
      const c = L.conn;
      if (!c || !c.open || !c._wasOpen || c._retired || L.relinking || L.proto < 5) continue;
      sendTo(L, { t: 'ping' });
      if (document.visibilityState === 'visible' && !L.away && now > L.graceUntil && now - L.lastHeard > LIVE_TIMEOUT) linkLost(L, c);
      // v100: they said their page was closing; if nothing comes back for 12 seconds, start reconnecting (it ends after 25 more)
      else if (L.softGone && now - L.lastHeard > 12000) linkLost(L, c);
      if (document.visibilityState === 'visible' && L.away && now > L.graceUntil) {
        if (now - L.lastHeard > AWAY_T()[1]) { removeLink(L, T("{0} didn't come back. They may have closed Telegrf.", nameOf(L))); continue; }
        if (now - L.lastHeard > AWAY_T()[0] && !L.quiet) { L.quiet = true; showPeer(); sysLine(T("{0} isn't responding. They may have closed Telegrf. Messages will be delivered if they come back.", nameOf(L))); }
      }
    }
    // Messages that haven't arrived after a few seconds say so.
    for (const p of pending.values()) {
      if (p.slow || now - p.at < 6000) continue;
      p.slow = true;
      const who = [...p.waiting].map(id => links.get(id)).filter(Boolean);
      p.meta.textContent = T('Not delivered yet') + (who.length === 1 && (who[0].away || who[0].relinking) ? ' · ' + T('{0} is away', nameOf(who[0])) : '');
      p.meta.classList.add('slow');
    }
  }, PING_EVERY);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && staleCheck()) return;
    for (const L of members()) {
      const c = L.conn;
      if (!c || !c.open || c._retired || L.proto < 5) continue;
      if (document.visibilityState === 'hidden') { sendTo(L, { t: 'away' }); continue; }
      sendTo(L, { t: 'back' }); sendTo(L, { t: 'ping' });
      // Coming back to the app: if someone doesn't answer within a few seconds, reconnect to them.
      L.graceUntil = Date.now() + 6000;
      L.lastHeard = Math.min(L.lastHeard, Date.now() - LIVE_TIMEOUT + 6000);
    }
  });
  // Closing or restarting the page: newer phones wait a little in case it comes straight back; older ones are told goodbye.
  window.addEventListener('pagehide', e => {
    if (e.persisted) return;
    // v95: in the app, closing it means leaving the call (the web page can restart by itself, the app doesn't)
    // v100: on a computer, closing the tab or window means leaving too: computers don't restart pages by themselves
    const leaving = NATIVE || !MOBILE_WEB;
    if (leaving) forgetSess(); else saveSess();
    for (const L of members()) sendTo(L, L.proto >= 15 && !leaving ? { t: 'gone' } : { t: 'bye' });
    if (act && act.host) sendAll({ t: 'aend' });
  });

  // ---------- transfer list ----------
  // voice: null for an ordinary file, or { duration, url, type } for a voice note (shown in the chat instead).
  // who: the other person's name in a group ("to Maria" / "from Maria"). hidden: a copy that isn't shown.
  function addRow(dir, name, size, voice, who, hidden) {
    const li = document.createElement('li');
    const photo = !!(voice && voice.photo);
    li.className = voice ? 'msg ' + (photo ? 'photo ' : 'voice ') + (dir === 'in' ? 'them' : 'me') : 'item';
    li.innerHTML = '<span class="dir ' + dir + '">' + (dir === 'in' ? T('Got') : T('Sent')) + '</span><span class="name"></span><span class="meta"></span><span class="bar"><i></i></span><div class="ctrls" hidden></div><div class="actions" hidden></div>';
    li.querySelector('.name').textContent = name;
    li._who = who ? (dir === 'in' ? T('from {0}', who) : T('to {0}', who)) : '';
    li.querySelector('.meta').textContent = voice ? (photo ? T('Photo') : T('Voice note')) + ' · ' + (dir === 'in' ? T('receiving…') : T('sending…'))
      : fmtSize(size) + ' · ' + (dir === 'in' ? T('receiving') : T('waiting')) + (li._who ? ' · ' + li._who : '');
    li._size = size; li._t0 = performance.now(); li._base = 0; li._dir = dir;
    li._voice = !!voice && !photo; li._photo = photo; li._dur = voice ? voice.duration || 0 : 0;
    if (hidden) return li;
    if (voice) {
      msgs.querySelectorAll('.msg-meta.done').forEach(el => el.remove());
      msgs.append(li);
      if (photo) { if (voice.url) attachPhoto(li, voice.url, name, voice.blob); }
      else if (voice.url) attachPlayer(li, voice.url, voice.type);
      scrollChat();
    } else { $('#list').prepend(li); updateHistory(); }
    return li;
  }
  // Pause / Resume / Stop buttons on a row that is still moving. An empty list removes them.
  function setCtrls(li, btns) {
    const box = li && li.querySelector('.ctrls'); if (!box) return;
    box.textContent = ''; box.hidden = !btns.length;
    for (const [label, fn, quiet] of btns) {
      const b = document.createElement('button'); b.type = 'button'; b.className = quiet ? 'quiet' : 'ghost';
      b.textContent = label; b.onclick = fn; box.append(b);
    }
  }
  const fmtDur = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function attachPlayer(li, url, type) {
    const acts = li.querySelector('.actions'); acts.hidden = false; acts.textContent = '';
    const au = document.createElement('audio');
    if (type && au.canPlayType && au.canPlayType(type) === '') {
      const t = document.createElement('span'); t.textContent = T("This device can't play this voice note.");
      const a = document.createElement('a'); a.className = 'btn quiet'; a.href = url; a.download = li.querySelector('.name').textContent; a.textContent = T('Save it');
      acts.append(t, a); return;
    }
    au.controls = true; au.preload = 'metadata'; au.src = url;
    au.setAttribute('aria-label', T('Voice note'));
    acts.append(au);
    setTimeout(() => { try { addTranscriptBtn(li, url); } catch (_) {} }, 0);
  }
  function setMeta(li, text) { if (li && !li.classList.contains('done') && !li.classList.contains('fail')) li.querySelector('.meta').textContent = text; }
  function setProgress(li, done) {
    if (li.classList.contains('done') || li.classList.contains('fail')) return;
    const p = li._size ? Math.min(1, done / li._size) : 1;
    li.querySelector('.bar i').style.width = (p * 100).toFixed(1) + '%';
    if (li._voice || li._photo) { li.querySelector('.meta').textContent = (li._photo ? T('Photo') : T('Voice note')) + ' · ' + (li._dir === 'in' ? T('receiving {0}%', Math.round(p * 100)) : T('sending {0}%', Math.round(p * 100))); return; }
    const secs = (performance.now() - li._t0) / 1000;
    const rate = secs > 0.3 ? ' · ' + fmtSize(Math.max(0, done - li._base) / secs) + '/s' : '';
    li.querySelector('.meta').textContent = T('{0} of {1}', fmtSize(done), fmtSize(li._size)) + rate + (li._who ? ' · ' + li._who : '');
  }
  function doneRow(li, text) {
    setCtrls(li, []);
    li.classList.remove('fail'); li.classList.add('done'); li.querySelector('.bar i').style.width = '100%';
    if (li._voice && !text) text = T('Voice note') + ' · ' + fmtDur(li._dur) + (li._dir === 'out' ? ' · ' + T('Delivered') : '');
    if (li._photo && !text) text = li._dir === 'out' ? T('Delivered') : ' ';
    li.querySelector('.meta').textContent = text || (fmtSize(li._size) + ' · ' + (li._dir === 'in' ? T('received') : T('delivered')) + (li._who ? ' · ' + li._who : ''));
    updateHistory();
  }
  function failRow(li, text) {
    if (!li || li.classList.contains('done') || li.classList.contains('fail')) return;
    setCtrls(li, []);
    li.classList.add('fail'); li.querySelector('.meta').textContent = text || T('Stopped. Connect again and resend.');
    updateHistory();
  }

  // ---------- clearing the list of finished files ----------
  const finishedRows = () => [...document.querySelectorAll('#list > li.done, #list > li.fail')];
  function updateHistory() {
    const head = $('#listhead'); if (!head) return;
    head.hidden = !$('#list').children.length;
    const btn = $('#clearhist'); btn.hidden = !finishedRows().length;
    if (btn.hidden) resetClear();
  }
  let clearArmed = null;
  function resetClear() { clearTimeout(clearArmed); clearArmed = null; const b = $('#clearhist'); b.textContent = T('Clear history'); b.classList.remove('armed'); }
  $('#clearhist').addEventListener('click', () => {
    const b = $('#clearhist');
    if (!clearArmed) {   // first tap asks; second tap clears
      b.textContent = T('Tap again to clear'); b.classList.add('armed');
      clearArmed = setTimeout(resetClear, 4000);
      return;
    }
    resetClear();
    const rows = finishedRows();
    for (const li of rows) {
      li.querySelectorAll('a[href^="blob:"]').forEach(a => { try { URL.revokeObjectURL(a.href); } catch (_) {} });
      li.remove();
    }
    updateHistory();
    note(NATIVE ? T('History cleared. Files saved on this phone are still in its folders.') : T('History cleared on this device.'));
  });
  function addButton(li, label, fn, quiet) {
    const acts = li.querySelector('.actions'); acts.hidden = false;
    const b = document.createElement('button'); if (quiet) b.className = 'quiet';
    b.textContent = label; b.onclick = fn; acts.append(b); return b;
  }
  // v117: music and video files get a Play button that opens Telegrf's player (plays from this device, nothing uploaded)
  const MP = () => window.TelegrfPlayer;
  function mediaRow(li, it) {
    if (!it || !MP() || !MP().isMedia(it.name, it.type)) return null;
    const item = MP().add(it); if (!item) return null;
    li._media = item.id;
    const b = addButton(li, '▶ ' + T('Play'), () => MP().open(item.id)); b.className = 'playbtn';
    const acts = li.querySelector('.actions'); acts.prepend(b);
    return item;
  }
  function mediaSource(s) {
    const base = { name: s.name, type: s.type || s.mime || '', who: T('You'), size: s.size };
    if (s.file) return Object.assign(base, { load: async () => URL.createObjectURL(s.file) });
    if (s.uri && NATIVE) return Object.assign(base, { load: () => nativeBlobUrl(s.uri, s.size, base.type) });
    return null;
  }
  // a saved file on the phone, read into memory so the player can use it (big files take a moment)
  async function nativeBlobUrl(uri, size, type) {
    if (size > 400 * 1024 * 1024) { note(T('That file is too big to play here. Tap Open to play it in another app.'), 'warn'); throw new Error('big'); }
    const parts = [], CH = 1024 * 1024; let o = 0;
    if (size > 20 * 1024 * 1024) note(T('Getting it ready to play…'));
    while (o < size) { const r = await nat('readChunk', { uri, offset: o, length: Math.min(CH, size - o) }); const b = fromB64(r.data); if (!b.byteLength) break; parts.push(b); o += b.byteLength; }
    return URL.createObjectURL(new Blob(parts, { type: type || '' }));
  }

  // ---------- receiving ----------
  const ACT_TYPES = new Set(['hello', 'ping', 'bye', 'accept', 'busy', 'away', 'back', 'profile', 'avatar', 'av', 'lang', 'ac', 'aheart', 'acount', 'aend', 'gone', 'numid']);
  function onData(L, d) {
    if (act && typeof d !== 'string') return;        // no files during Active
    if (typeof d === 'string') {
      let m; try { m = JSON.parse(d); } catch (_) { return; }
      const c = L.conn;
      if (act && L.member && !ACT_TYPES.has(m.t)) return;
      // Until someone is let in, only the introductions are listened to.
      if (!L.member && !['hello', 'ping', 'bye', 'accept', 'busy', 'away', 'back', 'profile', 'avatar', 'av', 'numid', 'wait'].includes(m.t)) return;
      switch (m.t) {
        case 'hello': {
          const first = !c._gotHello;
          c._gotHello = true; c._hello = true;
          if (m.got) c._heardBack = true;          // they have our hello too
          if ((m.v || 2) < 5) c._heardBack = true;  // older Telegrf doesn't confirm; stop resending
          L.dev = m.name || 'device'; L.proto = m.v || 2;
          if (typeof m.dk === 'string' && /^[0-9a-f]{32}$/.test(m.dk)) L.dk = m.dk;
          L.meshHello = !!m.mesh; L.helloTk = typeof m.tk === 'string' ? m.tk : null; L.actHost = !!m.act; L.ringTk = typeof m.ring === 'string' ? m.ring.slice(0, 40) : null; L.roomHello = typeof m.room === 'string' ? m.room.slice(0, 40) : null;
          setPeerLang(L, typeof m.lang === 'string' ? m.lang : null, first);
          if (typeof m.user === 'string') gotProfile(L, m);
          if (!m.got && c._sendHello) c._sendHello();
          if (first) sendNumId(L);            // again now the link surely works: the first copy can be lost
          if (first && c._resume && L.member) {
            c._resume = false;
            // v95: they hung up (or are in another call) and we were only reconnecting on our own: end it here, don't rejoin
            if (L.proto >= 26 && !m.in) { c._bye = true; removeLink(L, T('{0} left the call.', nameOf(L))); break; }
            relinkDone(L); sendLater(c, { t: 'accept' });
          }
          L.rlHello = !!m.rl;
          if (!L.member) {
            if (first && L.dialer && L.proto >= 9 && myPhoto) { sendPhoto(L); c._photoSent = true; }   // the one asking shows who they are
            if (first) gateHello(L);
            break;
          }
          if (first) afterJoinHello(L); else { showPeer(); setComposer(); setTalkUI(); }
          break;
        }
        case 'ping': break;
        case 'accept':
          if (!L.awaitAccept) break;
          // Calling a number: only go in once that phone has proved the number is really theirs.
          if (L.callNum && !(L.numOk && L.num === L.callNum)) { L.acceptPending = true; break; }
          L.awaitAccept = false; clearTimeout(L.acceptTimer); joinLink(L); afterJoinHello(L);
          break;
        case 'away': L.away = true; showPeer(); break;
        case 'gone': L.away = true; L.softGone = true; break;
        case 'back': L.away = false; L.softGone = false; L.quiet = false; showPeer(); break;
        case 'bye': if (c) c._bye = true; removeLink(L); break;
        case 'roster': gotRoster(L, m); break;
        case 'numid': gotNumId(L, m); break;
        case 'trsaved': sysLine(T('{0} saved a transcript of this call.', nameOf(L)), true); break;
        case 'ac': gotAct(L, m); break;
        case 'aheart': gotHeart(L); break;
        case 'acount': if (act && !act.host && L === act.L) { act.count = Math.max(0, Math.min(999, +m.n || 0)); if (!!m.bc !== document.body.classList.contains('bcwatch')) { document.body.classList.toggle('bcwatch', !!m.bc); vfit($('#actvideo')); } renderActive(); } break;
        case 'aend': if (act && !act.host && L === act.L) actEnded(); break;
        case 'msg': gotMessage(L, m); break;
        case 'react': gotReaction(L, m); break;
        case 'edit': gotEdit(L, m); break;
        case 'payreq': gotPayReq(L, m); break;
        case 'poll': gotPoll(L, m); break;
        case 'vote': gotVote(L, m); break;
        case 'game': gotGame(L, m); break;
        case 'gmove': gotGameMove(L, m); break;
        case 'gm': if (window.TelegrfGames && L.member) TelegrfGames.got(L.id, m); break;
        case 'vo': gotVoPiece(L, m); break;
        case 'voseen': gotVoSeen(L, m); break;
        case 'disap': gotDisap(L, m); break;
        case 'share': gotShare(L, m); break;
        case 'wait': gotWait(L, m); break;
        case 'ink': gotInk(L, m); break;
        case 'watchend': gotWatchEnd(L); break;
        case 'dopen': gotDopen(L, m); break;
        case 'dpg': gotDpg(L, m); break;
        case 'dpage': gotDpage(L, m); break;
        case 'dclose': gotDclose(L, m); break;
        case 'dlay': gotDlay(L, m); break;
        case 'dpt': gotDpt(L, m); break;
        case 'dmk': gotDmk(L, m); break;
        case 'dtyp': gotDtyp(L, m); break;
        case 'tco': gotTco(L, m); break;
        case 'tcs': gotTcs(L, m); break;
        case 'tcz': gotTcz(L, m); break;
        case 'dclr': gotDclr(L, m); break;
        case 'dadd': gotDadd(L, m); break;
        case 'dmdel': gotDmdel(L, m); break;
        case 'dmv': gotDmv(L, m); break;
        case 'dsaveask': gotDsaveAsk(L, m); break;
        case 'recask': gotRecAsk(L, m); break;
        case 'recans': gotRecAns(L, m); break;
        case 'recon': gotRecOn(L, m); break;
        case 'recoff': gotRecOff(L, m); break;
        case 'recstop': gotRecStop(L, m); break;
        case 'class': gotClass(L, m); break;
        case 'spot': gotSpot(L, m); break;
        case 'muteall': gotMuteAll(L); break;
        case 'hand': gotHand(L, m); break;
        case 'helpoffer': gotHelpOffer(L); break;
        case 'helpno': gotHelpNo(L); break;
        case 'helpon': gotHelpOn(L, m); break;
        case 'helpoff': gotHelpOff(L); break;
        case 'helpshow': gotHelpShow(L, m); break;
        case 'helpdo': gotHelpDo(L, m); break;
        case 'helpprog': gotHelpProg(L, m); break;
        case 'pvopen': gotPvOpen(L, m); break;
        case 'pvclose': gotPvClose(L); break;
        case 'pvpt': gotPvPt(L, m); break;
        case 'pvmk': gotPvMk(L, m); break;
        case 'pvundo': gotPvUndo(L, m); break;
        case 'pvclr': gotPvClr(L); break;
        case 'pvfrz': gotPvFrz(L, m); break;
        case 'pvfp': gotPvFp(L, m); break;
        case 'pvask': gotPvAsk(L, m); break;
        case 'pvsaved': gotPvSaved(L); break;
        case 'dfld': gotDfld(L, m); break;
        case 'dfv': gotDfv(L, m); break;
        case 'dperm': gotDperm(L, m); break;
        case 'del': gotDelete(L, m); break;
        case 'lfx': gotLive(L, m); break;
        case 'vid': gotVideoState(L, m); break;
        case 'vidend': gotVideoEnd(L, m); break;
        case 'lang': setPeerLang(L, typeof m.lang === 'string' ? m.lang : null, false); break;
        case 'profile': gotProfile(L, m); break;
        case 'avatar': gotAvatar(L, m); break;
        case 'av': gotPhotoPiece(L, m); break;
        case 'msgack': {
          const p = pending.get(m.id);
          if (p) { p.waiting.delete(L.id); if (!p.waiting.size) { p.meta.textContent = T('Delivered'); p.meta.classList.remove('slow'); p.meta.classList.add('done'); pending.delete(m.id); } }
          break;
        }
        case 'typing': showTyping(L, m); break;
        case 'chirp': gotChirp(L); break;
        case 'ptt': remoteTalking(L, !!m.on); break;
        case 'busy': {
          const msg = m.act ? T('This Showtime stream is full right now. Try again in a little while.') : m.full ? T('That call is full (up to {0} people).', MAX_PEOPLE) : m.declined ? T("They didn't accept. You can ask them to try again.") : T('That device is already connected to someone else.');
          setConnecting(false);
          if (ringing && ringing.L === L) { c._retired = true; dropLink(L); endRinging(m.declined ? T('{0} didn\'t answer.', ringing.name) : msg); break; }
          if (!L.member) {                    // turned away (declined, full or blocked) before joining
            c._retired = true; clearTimeout(L.acceptTimer); L.awaitAccept = false; dropLink(L);
            if (!inSession) note(msg, 'warn');
            break;
          }
          if (!c._gotHello) {                 // turned away before joining: go back quietly with this message
            c._retired = true;
            if (L.member && members().length <= 1) finishSession(msg, 'warn');
            else { dropLink(L); showPeer(); note(msg, 'warn'); }
          } else note(msg, 'warn');
          break;
        }
        case 'meta': beginIncoming(L, m); break;
        case 'end': if (L.incoming && (L.incoming.id === m.id || !m.id)) endIncoming(L); break;
        case 'start': if (L.current && L.current.id === m.id) { L.current.startFrom = m.from; if (L.current.wake) L.current.wake(); } break;
        case 'ack': if (L.current && L.current.id === m.id) { L.current.acked = m.n; if (L.current.wake) L.current.wake(); } break;
        case 'cancel': {
          if (L.current && L.current.id === m.id) { L.current.cancelled = true; if (L.current.wake) L.current.wake(); }
          const qi = L.queue.findIndex(j => j.id === m.id);   // a paused or waiting file the other side no longer wants
          if (qi >= 0) failRow(L.queue.splice(qi, 1)[0].row, T('{0} stopped this file.', isGroup() ? nameOf(L) : T('The other device')));
          if (L.incoming && L.incoming.id === m.id) { abortInc(L.incoming, T('The sender stopped this file.')); L.incoming = null; if (!anyBusy()) awake(false); }
          const part = L.partials.get(m.id);
          if (part) { L.partials.delete(m.id); abortInc(part, T('The sender stopped this file.')); }
          break;
        }
        case 'pause':   // the sender paused: keep what arrived so it can carry on later
          if (L.incoming && L.incoming.id === m.id && !L.incoming.skip && !L.incoming.failed) {
            const inc = L.incoming; L.incoming = null;
            if (inc._raf) { cancelAnimationFrame(inc._raf); inc._raf = 0; }
            L.partials.set(inc.id, inc); setMeta(inc.row, T('Paused by the sender') + ' · ' + T('{0} of {1}', fmtSize(inc.got), fmtSize(inc.size)));
            if (inc.native) flushNative(inc);
            if (!anyBusy()) awake(false);
          }
          break;
      }
      return;
    }
    const inc = L.incoming;
    if (!inc || inc.failed || inc.skip) return;
    const u8 = d instanceof ArrayBuffer ? new Uint8Array(d) : (ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : null);
    if (!u8) return;
    inc.got += u8.byteLength;
    if (inc.native) {
      inc.pend.push(u8); inc.pendLen += u8.byteLength;
      if (inc.pendLen >= READ) flushNative(inc);
    } else {
      inc.chunks.push(u8);
      maybeAck(inc, inc.got);
    }
    if (!inc._raf) { inc._raf = requestAnimationFrame(() => { inc._raf = 0; setProgress(inc.row, inc.got); }); }
  }

  function maybeAck(inc, written) {
    if (!inc.ack) return;
    if (written - inc.lastAck >= ACK_EVERY || written >= inc.size) { inc.lastAck = written; sendTo(inc.L, { t: 'ack', id: inc.id, n: written }); }
  }

  function beginIncoming(L, m) {
    const reply = from => { if (m.resumable) sendTo(L, { t: 'start', id: m.id, from }); };
    if (L.incoming && !L.incoming.skip) { abortInc(L.incoming, T('The sender stopped this file.')); }
    L.incoming = null;
    if (m.id && L.completed.has(m.id)) { L.incoming = { id: m.id, skip: true, L }; reply(m.size || 0); return; }
    const part = m.id ? L.partials.get(m.id) : null;
    if (part) L.partials.delete(m.id);
    if (part && !part.failed && m.resumable) {
      L.incoming = part; part.lastAck = 0; part.ack = !!m.ack; awake(true);
      setMeta(part.row, T('Resuming…'));
      if (part.native) {
        flushNative(part).then(() => {
          if (L.incoming !== part || part.failed) return;
          part.got = part.written;
          part.row._t0 = performance.now(); part.row._base = part.got;
          reply(part.written);
        }).catch(() => {});
      } else {
        part.row._t0 = performance.now(); part.row._base = part.got;
        reply(part.got);
      }
      return;
    }
    if (part) abortInc(part, T('Interrupted.'));
    const voice = !!m.voice, photo = !!m.photo && !voice;
    const inc = { L, id: m.id, name: m.name || 'file', size: m.size || 0, type: m.type || 'application/octet-stream', voice, photo,
      ack: !!m.ack, resumable: !!m.resumable, got: 0, written: 0, lastAck: 0,
      row: addRow('in', m.name || 'file', m.size || 0, voice ? { duration: Number(m.duration) || 0 } : photo ? { photo: true } : null, isGroup() ? nameOf(L) : ''),
      native: NATIVE && !voice && !photo };   // voice notes and chat photos stay in the chat; they aren't saved to the phone's folders
    if ((voice || photo) && isGroup()) senderLabel(inc.row, L);
    if (voice || photo) { inc.row.dataset.key = L.id + '/' + String(m.mid || m.id).slice(0, 40); inc.row.dataset.from = L.id; }
    if (photo) openChat(15000);
    L.incoming = inc; awake(true);
    if (!voice && !photo) setCtrls(inc.row, [[T('Stop'), () => stopIncoming(inc), true]]);
    if (inc.native) {
      inc.pend = []; inc.pendLen = 0;
      inc.chain = nat('saveOpen', { name: inc.name, mime: inc.type }).then(r => { inc.handle = r.handle; });
      inc.chain.catch(() => failIncoming(inc));
    } else {
      inc.chunks = [];
    }
    reply(0);
  }

  function flushNative(inc) {
    if (!inc.pendLen) return inc.chain;
    const buf = new Uint8Array(inc.pendLen); let o = 0;
    for (const p of inc.pend) { buf.set(p, o); o += p.byteLength; }
    inc.pend = []; inc.pendLen = 0;
    inc.chain = inc.chain.then(() => {
      if (inc.failed) return;
      return nat('saveAppend', { handle: inc.handle, data: toB64(buf) }).then(() => { inc.written += buf.byteLength; if (inc.L.incoming === inc) maybeAck(inc, inc.written); });
    });
    inc.chain.catch(() => failIncoming(inc));
    return inc.chain;
  }

  function failIncoming(inc) {
    if (inc.failed) return; inc.failed = true;
    failRow(inc.row, T("Couldn't save this file. Check that the phone has free space."));
    sendTo(inc.L, { t: 'cancel', id: inc.id });
    if (inc.handle) nat('saveAbort', { handle: inc.handle }).catch(() => {});
    if (inc.L.incoming === inc) inc.L.incoming = null;
  }

  function abortInc(inc, text) {
    if (!inc || inc.skip) return;
    inc.failed = true; failRow(inc.row, text);
    if (inc.native && inc.chain) inc.chain.then(() => inc.handle && nat('saveAbort', { handle: inc.handle })).catch(() => {});
    inc.chunks = null;
  }
  function stopIncoming(inc) {
    if (inc.failed || inc.row.classList.contains('done')) return;
    const L = inc.L;
    sendTo(L, { t: 'cancel', id: inc.id });
    if (L.incoming === inc) L.incoming = null;
    if (L.partials.get(inc.id) === inc) L.partials.delete(inc.id);
    abortInc(inc, T('You stopped this file.'));
    if (!anyBusy()) awake(false);
  }
  function dropPartials(L) { for (const inc of L.partials.values()) abortInc(inc, T('Interrupted. Ask for it to be sent again.')); L.partials.clear(); }

  // Pause whatever is moving when a link drops, so it can continue on the next link.
  function suspendTransfers(L) {
    if (L.incoming) {
      const inc = L.incoming; L.incoming = null;
      if (!inc.skip && !inc.failed) {
        if (inc.resumable) {
          L.partials.set(inc.id, inc); setMeta(inc.row, T('Interrupted · will resume'));
          if (inc.native) flushNative(inc);
        } else abortInc(inc, T('Interrupted. Ask for it to be sent again.'));
      }
    }
    if (L.current) {
      const j = L.current; L.current = null;
      j.aborted = true; if (j.wake) j.wake();
      L.queue.unshift(j); if (!j.paused) setMeta(j.row, T('Interrupted · will resume'));
    }
  }

  function endIncoming(L) {
    const inc = L.incoming; L.incoming = null;
    if (!inc || inc.skip) return;
    if (inc.native) {
      flushNative(inc).then(() => nat('saveClose', { handle: inc.handle })).then(r => {
        L.completed.add(inc.id);
        doneRow(inc.row, fmtSize(inc.size) + ' · ' + T('saved to {0}', r.location || T('Downloads')) + (inc.row._who ? ' · ' + inc.row._who : ''));
        const mime = r.mime || inc.type;
        mediaRow(inc.row, { name: inc.name, type: mime, who: nameOf(L), size: inc.size, load: () => nativeBlobUrl(r.uri, inc.size, mime) });
        addButton(inc.row, T('Open'), () => nat('openFile', { uri: r.uri, mime }).then(o => {
          if (o && o.needsPermission) note(T('Allow Telegrf to install apps on the screen that just opened, then come back and tap Open again.'));
          else if (o && o.installBlocked) note(T('Open your Files app and look in {0}.', r.location || 'Download/Telegrf'));
        }).catch(() => note(T('No app on this phone can open that file type.'), 'warn')));
        addButton(inc.row, T('Share'), () => nat('shareFile', { uri: r.uri, mime }).catch(() => {}), true);
        addButton(inc.row, T('Show in folder'), () => nat('showInFolder', { location: r.location || 'Download/Telegrf' }).then(o => {
          if (o && o.exact === false) note(T('Opened Downloads. Look in the {0} folder.', r.location || 'Download/Telegrf'));
        }).catch(() => note(T('Open your Files app and look in {0}.', r.location || 'Download/Telegrf'), 'warn')), true);
        if (inc.ack) sendTo(L, { t: 'ack', id: inc.id, n: inc.size });
      }).catch(() => failIncoming(inc)).finally(() => { if (!anyBusy()) awake(false); });
      return;
    }
    L.completed.add(inc.id);
    const blob = new Blob(inc.chunks, { type: inc.type }); inc.chunks = null;
    if (inc.photo) {
      doneRow(inc.row);
      attachPhoto(inc.row, URL.createObjectURL(blob), inc.name, blob);
      scrollChat(); messageAlert(); notifyNew();
      if (!anyBusy()) awake(false);
      return;
    }
    if (inc.voice) {
      doneRow(inc.row);
      attachPlayer(inc.row, URL.createObjectURL(blob), inc.type);
      scrollChat(); messageAlert(); notifyNew();
      if (!anyBusy()) awake(false);
      return;
    }
    doneRow(inc.row);
    const url = URL.createObjectURL(blob);
    mediaRow(inc.row, { name: inc.name, type: inc.type, who: nameOf(L), size: inc.size, url });
    const acts = inc.row.querySelector('.actions'); acts.hidden = false;
    const a = document.createElement('a'); a.className = 'btn'; a.href = url; a.download = inc.name; a.textContent = T('Save');
    acts.append(a);
    let file = null; try { file = new File([blob], inc.name, { type: inc.type }); } catch (_) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      addButton(inc.row, /^(image|video)\//.test(inc.type) ? T('Save to Photos / Share') : T('Share'), () => navigator.share({ files: [file] }).catch(() => {}), true);
    }
    if (/^image\//.test(inc.type)) { const v = document.createElement('a'); v.className = 'btn quiet'; v.href = url; v.target = '_blank'; v.rel = 'noopener'; v.textContent = T('View'); acts.append(v); }
    buzz(30);
    if (!anyBusy()) awake(false);
  }

  // ---------- sending ----------
  // Each person has their own queue, so a slow phone in a group doesn't hold up the others.
  const fromFile = f => ({ file: f, name: f.name, size: f.size, type: f.type, read: (o, n) => f.slice(o, o + n).arrayBuffer() });
  const fromShared = s => ({ name: s.name, size: s.size, type: s.mime || '', read: (o, n) => nat('readChunk', { uri: s.uri, offset: o, length: n }).then(r => fromB64(r.data)) });

  function enqueue(sources, targets) {
    const to = (targets || members()).filter(L => L.member && !L.gone);
    if (!to.length) { note(T('Connect to another device first.'), 'warn'); return; }
    const named = to.length > 1 || isGroup();
    for (const s of sources) {
      if (!s.mid) s.mid = uid();
      to.forEach((L, k) => {
        // A voice note shows as one bubble in the chat; the copies going to other people stay out of sight.
        const chat = s.voice || s.photo, hidden = chat && k > 0;
        const spec = s.voice ? { duration: s.duration, url: s.url, type: s.type } : s.photo ? { photo: true, url: s.url, blob: s.blob } : null;
        const job = { L, src: s, id: uid(), row: addRow('out', s.name, s.size, spec, named && !chat ? nameOf(L) : '', hidden) };
        if (chat && !hidden) job.row.dataset.key = peer.id + '/' + s.mid;
        L.queue.push(job);
        if (!chat) showSendCtrls(job);
        if (!chat && !hidden && k === 0) mediaRow(job.row, mediaSource(s));
      });
    }
    to.forEach(pump);
  }
  window.__cherDebug = () => members().map(L => ({ id: L.id, queue: L.queue.map(j => j.id + (j.paused ? ':p' : '')), current: L.current && L.current.id, sending: L.sending }));
  function showSendCtrls(job) {
    if (job.ending || job.row.classList.contains('done') || job.row.classList.contains('fail')) return;
    setCtrls(job.row, [job.paused ? [T('Resume'), () => resumeJob(job)] : [T('Pause'), () => pauseJob(job)], [T('Stop'), () => stopJob(job), true]]);
  }
  function pauseJob(job) {
    if (job.paused || job.ending) return;
    const L = job.L;
    job.paused = true;
    if (L.current === job) { job.pauseReq = true; job.aborted = true; if (job.wake) job.wake(); }
    if (job.started) sendTo(L, { t: 'pause', id: job.id });
    setMeta(job.row, T('Paused') + (job.sent ? ' · ' + T('{0} of {1}', fmtSize(job.sent), fmtSize(job.src.size)) : '') + (job.row._who ? ' · ' + job.row._who : ''));
    showSendCtrls(job);
  }
  function resumeJob(job) {
    if (!job.paused) return;
    job.paused = false;
    setMeta(job.row, job.L.current ? T('Waiting · will continue after the current file') : T('Resuming…'));
    showSendCtrls(job); pump(job.L);
  }
  function stopJob(job) {
    if (job.ending) return;
    const L = job.L;
    job.byMe = true;
    if (L.current === job) { job.cancelled = true; if (job.wake) job.wake(); }
    else { const i = L.queue.indexOf(job); if (i >= 0) L.queue.splice(i, 1); failRow(job.row, T('You stopped this file.')); }
    if (job.started) sendTo(L, { t: 'cancel', id: job.id });
  }
  async function pump(L) {
    if (L.sending || L.gone) return; L.sending = true; awake(true);
    try {
      while (live(L)) {
        const idx = L.queue.findIndex(j => !j.paused);   // paused files wait their turn without blocking the rest
        if (idx < 0) break;
        const job = L.queue.splice(idx, 1)[0];
        try { await sendFile(L, job); }
        catch (e) {
          let why = e && e.message;
          if (L.current === job) L.current = null;
          const wasPause = job.pauseReq; job.pauseReq = false;
          if (job.cancelled) {                  // stopped (even mid-pause or mid-reconnect): it is stopped
            why = 'cancelled'; const qi = L.queue.indexOf(job); if (qi >= 0) L.queue.splice(qi, 1);
          } else if (wasPause) {                // paused by the person: keep its place and wait for Resume
            if (!L.queue.includes(job)) L.queue.splice(Math.min(idx, L.queue.length), 0, job);
            continue;
          }
          if (why === 'aborted') continue;      // paused by a dropped link; it is back in the queue
          failRow(job.row, why === 'cancelled' ? (job.byMe ? T('You stopped this file.') : T('{0} stopped this file.', isGroup() ? nameOf(L) : T('The other device')))
            : why === 'read' ? T("Couldn't read this file.") : undefined);
          if (why === 'read') sendTo(L, { t: 'cancel', id: job.id });
        }
        if (L.current === job) L.current = null;
      }
    } finally {
      L.sending = false; if (!anyBusy()) awake(false);
    }
  }
  function waitFor(job, cond, ms) {
    return new Promise(res => {
      if (cond()) return res(true);
      let t = null;
      const iv = setInterval(() => job.wake && job.wake(), 15);
      const done = v => { if (job.wake === wake) job.wake = null; clearInterval(iv); clearTimeout(t); res(v); };
      const wake = () => { if (cond()) done(true); };
      job.wake = wake;
      if (ms) t = setTimeout(() => done(false), ms);
    });
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

  async function sendFile(L, job) {
    const c = L.conn, src = job.src, row = job.row;
    job.acked = 0; job.aborted = false; job.cancelled = false; job.startFrom = null; job.ending = false; L.current = job;
    if (!src.voice && !src.photo) showSendCtrls(job);
    const stop = () => job.aborted || job.cancelled || !c.open || L.conn !== c || L.gone;
    const check = () => {
      if (job.aborted) throw new Error('aborted');
      if (job.cancelled) throw new Error('cancelled');
      if (!c.open || L.conn !== c || L.gone) { job.aborted = true; throw new Error('aborted'); }
    };
    await waitFor(job, () => c._hello || stop(), 3000);
    check();
    const useAcks = L.proto >= 3, resumable = L.proto >= 5;
    c.send(JSON.stringify({ t: 'meta', id: job.id, name: src.name, size: src.size, type: src.type, ack: useAcks, resumable,
      voice: src.voice ? 1 : undefined, duration: src.voice ? src.duration : undefined, photo: src.photo ? 1 : undefined, mid: src.voice || src.photo ? src.mid : undefined }));
    job.started = true;
    let off = 0;
    if (resumable) {
      await waitFor(job, () => job.startFrom !== null || stop(), 20000);
      check();
      if (job.startFrom === null) { linkLost(L, c); throw new Error('aborted'); }
      off = Math.min(Math.max(0, Number(job.startFrom) || 0), src.size);
      job.acked = off; job.sent = off;
    }
    row._t0 = performance.now(); row._base = off;
    if (off || row._voice || row._photo) setProgress(row, off); else setMeta(row, fmtSize(src.size) + ' · sending' + (row._who ? ' · ' + row._who : ''));
    const ready = () => stop() ||
      (c.dataChannel.bufferedAmount < 1024 * 1024 && !(c.bufferSize > 0) && (!useAcks || off - job.acked < WINDOW));
    while (off < src.size) {
      let buf;
      try { buf = await withTimeout(src.read(off, Math.min(READ, src.size - off)), 30000); } catch (_) { throw new Error('read'); }
      if (!buf || !buf.byteLength) throw new Error('read');
      for (let i = 0; i < buf.byteLength; i += CHUNK) {
        await waitFor(job, ready);
        check();
        c.send(buf.slice(i, i + CHUNK));
      }
      off += buf.byteLength; job.sent = off;
      setProgress(row, off);
    }
    check();
    job.ending = true; setCtrls(row, []);   // everything is sent: too late to pause or stop
    c.send(JSON.stringify({ t: 'end', id: job.id }));
    if (useAcks) {
      await waitFor(job, () => job.acked >= src.size || stop());
      check();
    } else {
      await waitFor(job, () => c.dataChannel.bufferedAmount === 0 || stop());
      check();
    }
    doneRow(row);
  }

  // ---------- choosing who gets the files (groups) ----------
  let sendToSrcs = null;
  function chooseRecipients(srcs) {
    if (!srcs.length) return;
    const ms = members().filter(L => !L.gone);
    if (ms.length <= 1) { enqueue(srcs); return; }
    sendToSrcs = srcs;
    const total = srcs.reduce((n, s) => n + (s.size || 0), 0);
    $('#sendto-h').textContent = srcs.length === 1 ? T('Send {0} to…', srcs[0].name) : T('Send {0} files to…', srcs.length);
    $('#sendto-sub').textContent = fmtSize(total);
    const list = $('#sendto-list'); list.textContent = '';
    const row = (id, label, checked, avatar) => {
      const lab = document.createElement('label'); lab.className = 'pickrow'; lab.htmlFor = id;
      const av = document.createElement('span'); av.className = 'pickav'; av.setAttribute('aria-hidden', 'true');
      if (avatar && avatar.photo) { const im = document.createElement('img'); im.src = avatar.photo; im.alt = ''; av.append(im); }
      else av.textContent = avatar ? (initialsOf(avatar.user) || '•') : '★';
      const t = document.createElement('span'); t.className = 'pickname'; t.textContent = label;
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.id = id; cb.checked = checked;
      lab.append(av, t, cb); list.append(lab); return cb;
    };
    const all = row('sendto-all', T('Everyone'), true, null);
    const boxes = ms.map(L => { const cb = row('sendto-' + L.id.slice(-6), nameOf(L), true, L); cb._link = L; return cb; });
    const sync = () => { const n = boxes.filter(b => b.checked).length; all.checked = n === boxes.length; $('#sendto-go').disabled = !n; $('#sendto-go').textContent = n === boxes.length ? T('Send to everyone') : n === 1 ? T('Send to 1 person') : T('Send to {0} people', n); };
    all.addEventListener('change', () => { boxes.forEach(b => { b.checked = all.checked; }); sync(); });
    boxes.forEach(b => b.addEventListener('change', sync));
    $('#sendto-go').onclick = () => { const to = boxes.filter(b => b.checked).map(b => b._link); closeSheets(); if (to.length) enqueue(srcs, to); sendToSrcs = null; };
    sync();
    $('#sendto').hidden = false; $('#sendto-go').focus();
  }

  // ---------- files shared into the Android app ----------
  function renderWaiting() {
    $('#waiting').hidden = !waiting.length;
    $('#waitingcount').textContent = waiting.length === 1 ? '1 file ready to send: ' + waiting[0].name : waiting.length + ' files ready to send';
  }
  function takeShared(list) {
    if (!list || !list.length) return;
    const srcs = list.map(fromShared);
    if (members().some(live)) chooseRecipients(srcs);
    else { waiting = waiting.concat(srcs); renderWaiting(); }
  }

  // ---------- keep the screen on during transfers ----------
  async function awake(on) {
    if (NATIVE) { nat('keepAwake', { on: !!on }).catch(() => {}); return; }
    try {
      if (on && !wakeLock && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen');
      if (!on && wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (_) {}
  }

  // ---------- install (website only) ----------
  function setupInstall() {
    if (NATIVE) return;
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
    let deferred = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#install').hidden = false; });
    $('#installbtn').onclick = async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (_) {} deferred = null; $('#install').hidden = true; };
    const ios = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if (ios && !standalone && /^https:$/.test(location.protocol)) $('#iosinstall').hidden = false;
  }

  // ---------- sheets: add people, send to ----------
  function closeSheets() { for (const s of ['#settings', '#addpeople', '#sendto', '#personsheet', '#reportsheet', '#contactsheet', '#filesheet', '#numsheet']) $(s).hidden = true; }
  // ---------- the full-screen call layout ----------
  // During a call the pictures fill the screen and everything floats on top; files move into a sheet.
  const filesHome = { drop: $('#drop').parentNode, list: $('#list').parentNode, before: $('#leavewrap') };
  function setLive(on) {
    document.body.classList.toggle('live', !!on); requestAnimationFrame(() => fitPill());
    if (on && !act) tourSoon();
    document.documentElement.classList.toggle('incall', !!on);
    const fb = $('#filesbody');
    if (on) { fb.append($('#drop'), $('#listhead'), $('#list')); kbCheck(); }
    else {
      $('#filesheet').hidden = true; $('#livfilesdot').hidden = true;
      filesHome.drop.append($('#drop'));
      filesHome.list.insertBefore($('#listhead'), filesHome.before); filesHome.list.insertBefore($('#list'), filesHome.before);
    }
  }
  $('#livleave').addEventListener('click', () => disconnectByUser());
  // The More button opens a sheet of extra call tools; Files is the first of them.
  const openMore = () => {
    $('#mfilesdot').hidden = $('#livfilesdot').hidden; $('#livfilesdot').hidden = true;
    // v98: full screen lives here too (on phones the video bar keeps only the buttons everyone needs)
    $('#mfull').hidden = $('#vidbar').hidden || $('#vfull').hidden;
    $('#mfull span').textContent = $('#stage').classList.contains('full') ? T('Exit full screen') : T('Full screen');
    $('#moresheet').hidden = false;
  };
  $('#mfull').addEventListener('click', () => { closeMore(); $('#vfull').click(); });
  const closeMore = () => { $('#moresheet').hidden = true; };
  // ---------- v98: a one-time tour the first time someone is in a call ----------
  const TOUR = [['#livfiles', 'More has files, documents, games, class mode and much more.'],
    ['#ptt', 'Walkie-talkie: hold it down to talk, let go to listen.'],
    ['#settingsbtn', 'Settings and help are up here.']];
  let tourAt = -1, tourTimer = 0;
  function tourSoon() {
    if (tourAt >= 0 || navigator.webdriver && !window.__cherTour) return;
    let done = null; try { done = localStorage.getItem('cher-tour'); } catch (_) { return; }
    if (done) return;
    clearTimeout(tourTimer); tourTimer = setTimeout(() => { if (inSession && document.body.classList.contains('live')) tourShow(0); }, 1800);
  }
  const tourVisible = sel => { const e = $(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width && r.height && r.bottom > 0 && r.top < innerHeight ? e : null; };
  function tourShow(i) {
    while (i < TOUR.length && !tourVisible(TOUR[i][0])) i++;
    if (i >= TOUR.length) { tourEnd(); return; }
    tourAt = i; const e = tourVisible(TOUR[i][0]), r = e.getBoundingClientRect(), box = $('#tour'), ring = $('#tourring');
    $('#tourtext').textContent = T(TOUR[i][1]); $('#tourstep').textContent = T('{0} of {1}', i + 1, TOUR.length);
    $('#tournext').textContent = i === TOUR.length - 1 ? T('Got it') : T('Next');
    Object.assign(ring.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' }); ring.hidden = false;
    box.hidden = false; const bw = Math.min(320, innerWidth - 24), bh = box.offsetHeight;
    const left = Math.max(12, Math.min(innerWidth - bw - 12, r.left + r.width / 2 - bw / 2));
    const top = r.top > innerHeight / 2 ? Math.max(12, r.top - bh - 14) : Math.min(innerHeight - bh - 12, r.bottom + 14);
    Object.assign(box.style, { left: left + 'px', top: top + 'px', width: bw + 'px' });
  }
  function tourEnd() { tourAt = -1; $('#tour').hidden = true; $('#tourring').hidden = true; try { localStorage.setItem('cher-tour', '1'); } catch (_) {} }
  $('#tournext').addEventListener('click', () => tourShow(tourAt + 1));
  $('#tourskip').addEventListener('click', tourEnd);
  window.__cherUx = { noteUpdate: m => noteUpdate(m), tour: i => tourShow(i || 0) };
  addEventListener('resize', () => { if (tourAt >= 0) tourShow(tourAt); });
  $('#livfiles').addEventListener('click', openMore);
  $('#moreclose').addEventListener('click', closeMore);
  $('#moresheet').addEventListener('click', e => { if (e.target.id === 'moresheet') closeMore(); });
  $('#mfiles').addEventListener('click', () => { closeMore(); $('#mfilesdot').hidden = true; $('#filesheet').hidden = false; $('#fsclose').focus(); });
  $('#fsclose').addEventListener('click', () => { $('#filesheet').hidden = true; });
  $('#filesheet').addEventListener('click', e => { if (e.target.id === 'filesheet') $('#filesheet').hidden = true; });
  // A file arriving (or finishing) while the sheet is closed puts a dot on the Files button.
  new MutationObserver(() => { if (document.body.classList.contains('live') && $('#filesheet').hidden && $('#list').children.length) $('#livfilesdot').hidden = false; })
    .observe($('#list'), { childList: true });
  function updateAddPeople() {
    const btn = $('#addbtn'); if (!btn) return;
    const n = members().length + 1;
    btn.hidden = !inSession || !flags.groups;
    $('#addcount').textContent = T('{0} of {1} people in this call', n, MAX_PEOPLE);
    const old = !groupOk();
    $('#addfull').hidden = !(n >= MAX_PEOPLE || old);
    $('#addfull').textContent = old ? T('Someone in this call has an older version of Telegrf. Ask them to update it to add more people.') : T('This call is full.');
    $('#addcodebox').hidden = n >= MAX_PEOPLE || old;
  }
  $('#addbtn').addEventListener('click', () => { updateAddPeople(); $('#addpeople').hidden = false; $('#addclose').focus(); });
  $('#addclose').addEventListener('click', closeSheets);
  $('#sendto-cancel').addEventListener('click', () => { sendToSrcs = null; closeSheets(); });
  for (const s of ['#addpeople', '#sendto']) $(s).addEventListener('click', e => { if (e.target === $(s)) closeSheets(); });

  // ---------- wire up ----------
  const input = $('#theircode');
  // A 6-digit code connects; an 8-digit permanent number rings that person.
  let codeTimer = null;
  const goCode = d => { if (d.length === 6) connectTo(d); else if (d.length === 8 && NUM_OK()) callNumber(d); };
  input.addEventListener('input', () => {
    const d = digits(input.value).slice(0, NUM_OK() ? 8 : 6);
    input.value = d.length > 6 ? fmtNum(d) : d.length > 3 ? fmtCode(d) : d;
    $('#connect').textContent = d.length > 6 ? T('Call') : T('Connect');
    clearTimeout(codeTimer);
    if ($('#connect').disabled) return;
    if (d.length === 8) goCode(d);
    else if (d.length === 6) codeTimer = setTimeout(() => { if (digits(input.value) === d && !$('#connect').disabled) connectTo(d); }, NUM_OK() ? 1200 : 0);
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(codeTimer); goCode(digits(input.value)); } });
  $('#connect').onclick = () => {
    clearTimeout(codeTimer);
    const d = digits(input.value);
    if (d.length !== 6 && !(d.length === 8 && NUM_OK())) { note(NUM_OK() ? T('Type a 6-digit code or an 8-digit number.') : T('Type the 6-digit code shown on the other device.'), 'warn'); input.focus(); return; }
    goCode(d);
  };
  $('#disconnect').onclick = () => disconnectByUser();
  $('#files').addEventListener('change', e => { chooseRecipients([...e.target.files].map(fromFile)); e.target.value = ''; });
  $('#clearwaiting').onclick = () => { waiting = []; renderWaiting(); };

  // ---------- chat ----------
  // Messages travel over the same direct connections as files, straight to each person. Nothing is stored anywhere.
  const msgs = $('#msgs'), box = $('#msgbox'), pending = new Map(), seenMsgs = new Set();
  const BASE_TITLE = document.title;
  let lastTypingSent = 0, typingTimer = null, unread = 0, lastSender = null;
  const chatReady = () => members().some(L => live(L) && L.proto >= 4);

  // The chat follows new messages only while you're at the bottom. Scroll up to read and it stays put;
  // a "New messages" button appears instead, and tapping it jumps back down.
  let stick = true;
  const nearBottom = () => msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 48;
  function scrollChat(force) {
    if (!force && !stick) { if (msgs.scrollHeight > msgs.clientHeight + 4) $('#newmsgs').hidden = false; return; }
    stick = true; msgs.scrollTop = msgs.scrollHeight; $('#newmsgs').hidden = true; markScrolled();
  }
  // The fade at the top of the floating chat only shows once older messages have scrolled up under it.
  const markScrolled = () => msgs.classList.toggle('scrolled', msgs.scrollTop > 4);
  msgs.addEventListener('scroll', () => { stick = nearBottom(); if (stick) $('#newmsgs').hidden = true; markScrolled(); }, { passive: true });
  $('#newmsgs').addEventListener('click', () => scrollChat(true));
  const chatBox = document.querySelector('.chat');
  let chatTimer = null;
  function openChat() {}            // the chat no longer grows and shrinks; kept so callers stay simple
  function closeChatSoon() {}
  // Size the call screen so the pictures, chat and Beep/Talk buttons fit on one screen; files and Leave
  // are below. Recalculated when the screen size changes (keyboard, rotation, more people joining).
  function fitCall() {
    const sess = $('#session'); if (!sess || sess.hidden) return;
    if (document.body.classList.contains('live')) { chatBox.style.height = ''; return; }   // the full-screen layout sizes itself
    const vh = window.innerHeight, top = chatBox.getBoundingClientRect().top + window.scrollY;
    const tb = $('#talkbar'), talk = tb && !tb.hidden ? tb.offsetHeight + 16 : 0;
    const h = Math.max(240, Math.round(vh - top - talk - 16));
    const keep = stick;
    chatBox.style.height = h + 'px';
    if (keep) msgs.scrollTop = msgs.scrollHeight;
  }
  // Typing mode: when the keyboard opens over the message box, fit the call into
  // the space that is still visible so faces are not pushed off the top.
  const VV = window.visualViewport;
  const vvH = () => VV ? VV.height : window.innerHeight;
  let baseH = vvH(), typing = false;   // the screen's height with no keyboard, measured before anything is tapped
  // v113: the width actually on screen. Foldables (and some rotations) can leave the page laid out for the old,
  // wider screen, which pushed the call partly off the right edge; the call screen follows these instead.
  function vvSide() {
    const w = VV ? VV.width : window.innerWidth, l = VV ? VV.offsetLeft : 0, root = document.documentElement.style;
    if (w > 0) root.setProperty('--vvw', Math.round(w) + 'px');
    root.setProperty('--vvleft', Math.round(l) + 'px');
  }
  vvSide();
  function kbCheck() {
    const sess = $('#session');
    const focused = document.activeElement === box && sess && !sess.hidden;
    const h = vvH();
    if (!focused || !typing) baseH = focused ? Math.max(baseH, h) : h;
    // Keyboard open: the visible area got much shorter than the page (or than before the tap).
    const open = focused && (h < baseH - 120 || (!!VV && window.innerHeight - h > 120));
    const root = document.documentElement.style;
    root.setProperty('--vvh', Math.round(h) + 'px');
    root.setProperty('--vvtop', Math.round(VV ? VV.offsetTop : 0) + 'px');
    vvSide();
    if (open === typing) { if (open && stick) msgs.scrollTop = msgs.scrollHeight; return; }
    typing = open;
    const keep = stick;
    document.body.classList.toggle('kbmode', open);
    if (open) { chatBox.style.height = ''; window.scrollTo(0, 0); } else fitCall();
    if (open) $('#newmsgs').hidden = true;
    if (keep) requestAnimationFrame(() => { msgs.scrollTop = msgs.scrollHeight; });
  }
  if (VV) { VV.addEventListener('resize', kbCheck); VV.addEventListener('scroll', kbCheck); }
  // v114: folding, unfolding or rotating can report the new screen size late, after the last resize event, which left
  // the call screen sized for the old screen (empty space under the message box). Check again shortly after any
  // change, and keep an eye on it during a call so it always matches what is on screen.
  const vvLate = () => { for (const ms of [120, 400, 900, 1800]) setTimeout(kbCheck, ms); };
  window.addEventListener('resize', vvLate); window.addEventListener('orientationchange', vvLate);
  if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', vvLate);
  setInterval(() => {
    if (!document.body.classList.contains('live') || document.hidden) return;
    const cs = document.documentElement.style, h = Math.round(vvH()), w = Math.round(VV ? VV.width : innerWidth);
    if (cs.getPropertyValue('--vvh') !== h + 'px' || cs.getPropertyValue('--vvw') !== w + 'px') kbCheck();
  }, 700);
  // v119: laptops with a touchpad and no mouse. A two-finger up/down swipe over a row that only scrolls sideways
  // (effects, tabs, labels...) moves that row sideways; at either end the page scrolls as usual.
  document.addEventListener('wheel', e => {
    if (e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    for (let el = e.target; el && el.nodeType === 1 && el !== document.body; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return;   // a list that scrolls up and down: leave it
      if (el.scrollWidth > el.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) {
        const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1) * (getComputedStyle(el).direction === 'rtl' ? -1 : 1);
        const max = el.scrollWidth - el.clientWidth, x = Math.abs(el.scrollLeft);
        if ((e.deltaY > 0 && x >= max - 1) || (e.deltaY < 0 && x <= 0)) return;
        e.preventDefault(); el.scrollLeft += d; return;
      }
    }
  }, { passive: false });
  // iPhone: dragging anywhere on the call screen except a scrolling list would drag the whole page and bounce it.
  document.addEventListener('touchmove', e => {
    if (!document.body.classList.contains('live') || e.touches.length > 1) return;
    let el = e.target;
    while (el && el !== document.body) {
      if (el.scrollHeight > el.clientHeight + 1) { const oy = getComputedStyle(el).overflowY; if (oy === 'auto' || oy === 'scroll') return; }
      if (el.scrollWidth > el.clientWidth + 1) { const ox = getComputedStyle(el).overflowX; if (ox === 'auto' || ox === 'scroll') return; }
      el = el.parentElement;
    }
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  // and if anything did scroll the page, put it back
  window.addEventListener('scroll', () => { if (document.body.classList.contains('live') && !document.body.classList.contains('kbmode') && (window.scrollY || window.scrollX)) window.scrollTo(0, 0); }, { passive: true });
  window.addEventListener('resize', kbCheck);
  window.addEventListener('orientationchange', () => { baseH = 0; setTimeout(kbCheck, 300); });
  box.addEventListener('focus', () => { baseH = Math.max(baseH, vvH()); setTimeout(kbCheck, 60); setTimeout(kbCheck, 400); });
  box.addEventListener('blur', () => setTimeout(kbCheck, 80));
  window.addEventListener('resize', () => requestAnimationFrame(fitCall));
  new ResizeObserver(() => requestAnimationFrame(fitCall)).observe(document.querySelector('#stage'));
  new ResizeObserver(() => requestAnimationFrame(fitCall)).observe(document.querySelector('#tiles'));
  new ResizeObserver(() => requestAnimationFrame(fitCall)).observe(document.querySelector('#talkbar'));
  // Notices like "Maria joined the call" fade away after a few seconds (the pictures already show who's here),
  // so the chat stays clear when nobody is writing. Other notices stay.
  const NOTICE_MS = 8000;
  function sysLine(text, fade) {
    const li = document.createElement('li'); li.className = 'sys'; li.textContent = text;
    msgs.append(li); scrollChat(); lastSender = null;
    if (fade) fadeAway(li);
    return li;
  }
  function fadeAway(li) {
    setTimeout(() => { li.classList.add('gone'); setTimeout(() => { if (li.parentNode) li.remove(); }, 600); }, NOTICE_MS);
  }
  // In a group, show who wrote each run of messages.
  function senderLabel(before, L) {
    if (lastSender === L.id) return;
    lastSender = L.id;
    const s = document.createElement('li'); s.className = 'sender c' + L.color; s.textContent = nameOf(L);
    msgs.insertBefore(s, before);
  }
  function linkify(el, text) {
    // v117: "🎵 song.mp3 · 1:32 — vocals too loud" opens that file at 1:32 in the player
    const mn = typeof text === 'string' && /^🎵 (.{1,200}?) · (\d{1,2}(?::\d{2}){1,2}) — ([\s\S]*)$/.exec(text);
    if (mn && window.TelegrfPlayer) {
      const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'mnote';
      chip.textContent = '▶ ' + mn[1] + ' · ' + mn[2];
      chip.title = T('Open {0} at {1}', mn[1], mn[2]);
      chip.addEventListener('click', e => { e.stopPropagation(); TelegrfPlayer.open(mn[1], TelegrfPlayer.parseTime(mn[2])); });
      el.append(chip, ' ');
      text = mn[3];
    }
    const re = /\bhttps?:\/\/[^\s<>"']+/gi; let last = 0, m;
    while ((m = re.exec(text))) {
      const url = m[0].replace(/[).,!?;:]+$/, '');
      if (m.index > last) el.append(text.slice(last, m.index));
      const a = document.createElement('a');
      a.href = url; a.textContent = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      el.append(a);
      last = m.index + url.length; re.lastIndex = last;
    }
    if (last < text.length) el.append(text.slice(last));
  }
  function bubble(text, mine, re) {
    const li = document.createElement('li');
    li.className = 'msg ' + (mine ? 'me' : 'them');
    if (re) li.append(quoteEl(re));
    const body = document.createElement('span'); body.className = 'body'; body.dir = 'auto'; li._body = body; li.append(body);
    linkify(body, text);
    msgs.append(li); scrollChat();
    if (mine) { lastSender = null; li.dataset.name = T('You'); }
    return li;
  }
  function setComposer() {
    const ok = chatReady(), ms = members();
    box.disabled = !ok; $('#sendmsg').disabled = !ok && !rec; $('#mic').disabled = !ok;
    box.placeholder = ms.length && ms.every(L => L.relinking) ? T('Reconnecting…') : !ms.some(L => L.conn && L.conn.open) ? T('Connecting…')
      : ok ? (ms.length > 1 ? T('Message everyone') : T('Type a message')) : T('Update Telegrf on the other device to text');
    setComposerMode();
    setTalkUI();
  }
  function chatReset() {
    msgs.innerHTML = ''; xReset(); callToolsReset(); if (caps.on) setCaptions(false); stick = true; $('#newmsgs').hidden = true; pending.clear(); reactions.clear(); setReplyTo(null); lateEdits.clear(); closeReactMenu(); hideTyping(); trProgress.clear(); lastSender = null; updateTrBadge(); chatBox.classList.remove('open'); setTimeout(kbCheck, 0);
    box.value = ''; grow(); setComposer();
  }
  function chatClosed() { stopRecording(false); pending.clear(); hideTyping(); setComposer(); }
  function showTyping(L, m) {
    const t = $('#typing'); t.textContent = m && m.rec ? T('{0} is recording a voice note…', nameOf(L)) : T('{0} is typing…', nameOf(L));
    t.hidden = false; clearTimeout(typingTimer); typingTimer = setTimeout(hideTyping, 4000);
  }
  function hideTyping() { clearTimeout(typingTimer); $('#typing').hidden = true; }
  function grow() { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight, 120) + 'px'; box.style.overflowY = box.scrollHeight > 120 ? 'auto' : 'hidden'; }

  function sendMessage() {
    if (msgEdit) { finishEdit(); return; }
    const text = box.value.replace(/^\s+|\s+$/g, '');
    if (!text || !chatReady()) return;
    const id = uid(), body = text.slice(0, 5000);
    const to = members().filter(L => L.proto >= 4);
    let sent = 0;
    const re = replyTo ? { k: replyTo.k, n: replyTo.n, s: replyTo.s } : undefined;
    for (const L of to) { if (live(L)) { sendTo(L, { t: 'msg', id, text: body, lang: writeLang(), re }); sent++; } }
    if (!sent) { note(T("Couldn't send that message. Check the connection and try again."), 'warn'); return; }
    msgs.querySelectorAll('.msg-meta.done').forEach(el => el.remove());
    const mine = bubble(body, true, re); mine.dataset.key = peer.id + '/' + id; mine._text = body;
    setReplyTo(null);
    const meta = document.createElement('li'); meta.className = 'msg-meta'; meta.textContent = T('Sent');
    msgs.append(meta); pending.set(id, { meta, text: body, re, at: Date.now(), waiting: new Set(to.map(L => L.id)) });
    box.value = ''; grow(); box.focus(); scrollChat(true); setComposerMode();
    lastTypingSent = 0;
    if (LIVE_EMOJI[body]) sendLive(LIVE_EMOJI[body], true);   // a lone 🔥 🧊 ⛈️ or 🎆 also plays it live
  }


  // ======================= v69: polls, games, view-once photos, disappearing messages =======================
  // All of these travel straight between the phones like messages do; nothing is kept anywhere else.
  const XP = 19;
  function sendX(m) { let n = 0; for (const L of members()) if (live(L) && L.proto >= XP) { sendTo(L, m); n++; } if (!n) noteUpdate(T('The other person needs to update Telegrf for this.')); return n; }
  const xSeen = new Set();
  const firstTime = (L, id) => { const k = L.id + '/' + String(id).slice(0, 40); if (xSeen.has(k)) return false; xSeen.add(k); return true; };
  const clean = (s, n) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n) : '';
  const meId = () => peer && peer.id;
  const whoName = id => { if (id === meId()) return T('You'); const L = members().find(x => x.id === id); return L ? nameOf(L) : T('Someone'); };
  function xCard(cls, mine, L) {
    const li = document.createElement('li'); li.className = 'msg xcard ' + cls + ' ' + (mine ? 'me' : 'them');
    msgs.append(li); if (!mine && L && isGroup()) senderLabel(li, L); lastSender = mine ? null : lastSender;
    return li;
  }
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  function xSheet(id) { const s = $('#' + id); s.hidden = false; return s; }
  document.querySelectorAll('.xsheet').forEach(s => {
    s.addEventListener('click', e => { if (e.target === s || e.target.closest('.xclose')) s.hidden = true; });
  });

  // ---------- polls ----------
  const polls = new Map();
  function openPoll() {
    $('#pollq').value = ''; const box2 = $('#pollopts'); box2.innerHTML = '';
    for (let i = 0; i < 2; i++) addPollOpt();
    xSheet('pollsheet'); setTimeout(() => $('#pollq').focus(), 50);
  }
  function addPollOpt() {
    const box2 = $('#pollopts'); if (box2.children.length >= 4) return;
    const i = el('input', 'ctinput'); i.maxLength = 60; i.placeholder = T('Option {0}', box2.children.length + 1); box2.append(i);
    $('#polladd').hidden = box2.children.length >= 4;
  }
  $('#polladd').addEventListener('click', addPollOpt);
  $('#pollsend').addEventListener('click', () => {
    const q = clean($('#pollq').value, 120), o = [...$('#pollopts').children].map(i => clean(i.value, 60)).filter(Boolean);
    if (!q) { $('#pollq').focus(); return; } if (o.length < 2) { $('#pollopts').children[o.length].focus(); return; }
    const id = uid(); if (!sendX({ t: 'poll', id, q, o })) return;
    $('#pollsheet').hidden = true; showPoll(id, q, o, true, null);
  });
  function showPoll(id, q, o, mine, L) {
    const li = xCard('poll', mine, L); const p = { q, o, votes: new Map(), li }; polls.set(id, p);
    li.append(el('div', 'xtag', T('Poll')), el('b', 'xq', q));
    p.rows = o.map((name, i) => { const b = el('button', 'pollopt'); b.type = 'button'; const bar = el('span', 'pollbar'); const tx = el('span', 'polltx', name); const ct = el('span', 'pollct', '');
      b.append(bar, tx, ct); b.addEventListener('click', () => { if (p.votes.get(meId()) === i) return; p.votes.set(meId(), i); sendX({ t: 'vote', id, i }); drawPoll(p); }); li.append(b); return { b, bar, ct }; });
    p.total = el('small', 'xfoot', ''); li.append(p.total); drawPoll(p); scrollChat();
  }
  function drawPoll(p) {
    const n = p.votes.size, counts = p.o.map(() => 0); for (const v of p.votes.values()) if (counts[v] != null) counts[v]++;
    const mine = p.votes.get(meId());
    p.rows.forEach((r, i) => { const pct = n ? Math.round(counts[i] / n * 100) : 0; r.bar.style.width = (mine == null ? 0 : pct) + '%'; r.ct.textContent = mine == null ? '' : pct + '%'; r.b.classList.toggle('picked', mine === i); });
    p.total.textContent = n === 1 ? T('1 vote') : T('{0} votes', n);
  }
  function gotPoll(L, m) { if (!firstTime(L, m.id)) return; const q = clean(m.q, 120), o = (Array.isArray(m.o) ? m.o : []).slice(0, 4).map(x => clean(x, 60)).filter(Boolean); if (!q || o.length < 2) return; showPoll(String(m.id).slice(0, 40), q, o, false, L); messageAlert(); notifyNew(); }
  function gotVote(L, m) { const p = polls.get(String(m.id)); const i = +m.i; if (!p || !(i >= 0 && i < p.o.length)) return; p.votes.set(L.id, i); drawPoll(p); }

  // ---------- games ----------
  const WYR = [['Be able to fly', 'Be able to turn invisible'], ['Only text for a year', 'Only call for a year'], ['Live in the city', 'Live by the beach'], ['Have unlimited money', 'Have unlimited free time'],
    ['Never use social media again', 'Never watch a movie again'], ['Be famous', 'Be secretly rich'], ['Always be 10 minutes late', 'Always be 20 minutes early'], ['Read minds', 'See the future'],
    ['Eat only pizza forever', 'Never eat pizza again'], ['Travel to the past', 'Travel to the future'], ['Have a rewind button', 'Have a pause button'], ['Be the funniest person in the room', 'Be the smartest'],
    ['Lose your phone for a week', 'Lose your keys every day for a month'], ['Sing every word you say', 'Dance everywhere you walk'], ['Have a personal chef', 'Have a personal driver'], ['Know every language', 'Play every instrument'],
    ['Go on a road trip', 'Go on a cruise'], ['Live without music', 'Live without movies'], ['Be stuck in an elevator with your ex', 'Be stuck in one with your boss'], ['Have free flights for life', 'Have free food for life'],
    ['Be a famous singer', 'Be a famous athlete'], ['Always say what you think', 'Never speak again'], ['Have a pet dragon', 'Have a pet unicorn'], ['Win the lottery', 'Live twice as long'],
    ['Never feel cold again', 'Never feel hot again'], ['Only wear sweatpants', 'Only wear suits'], ['Know when you will die', 'Know how you will die'], ['Explore space', 'Explore the deep ocean'],
    ['Have your texts read out loud', 'Have your search history shown'], ['Live in a treehouse', 'Live on a houseboat']];
  const TRUTH = ['What was your most embarrassing moment this year?', 'Who was your first crush?', "What's a secret talent you have?", "What's the last lie you told?", "What's the weirdest thing you've ever eaten?",
    "What's your biggest pet peeve?", 'Who in your contacts would you call at 3 a.m.?', "What's the most childish thing you still do?", "What's the worst gift you've ever gotten?", "What's a song you secretly love?",
    'Have you ever pretended to be sick to skip something?', "What's the last thing you searched online?", "What's your most-used emoji?", "What's the craziest thing you've done for love?", 'What habit would you like to break?',
    "What's your guilty-pleasure TV show?", "What's the longest you've gone without your phone?", 'Who was the last person you stalked online?', "What's something you've never told your parents?", "What's your dream job, honestly?",
    'Have you ever sent a text to the wrong person?', "What's the most money you've wasted on something?", 'What would you do with a day of being invisible?', "What's your worst cooking disaster?", "What's a rumor you believed for way too long?",
    "What's the nicest thing a stranger did for you?", 'What would your autobiography be called?', "What's your most irrational fear?", "Who's the funniest person you know?", "What's the best advice you ever ignored?"];
  const DARE = ['Do your best impression of someone in this chat.', 'Sing the chorus of the last song you listened to.', 'Talk in an accent for the next 3 minutes.', 'Show the last photo in your camera roll.', 'Do 10 jumping jacks on camera.',
    'Speak only in questions for the next 2 minutes.', 'Send a live reaction of the group\'s choosing.', 'Tell a joke. If nobody laughs, tell another.', 'Do your best dance move for 15 seconds.', 'Say the alphabet backwards as fast as you can.',
    'Make the funniest face you can and hold it for 10 seconds.', 'Describe your day like a movie trailer.', 'Let the group pick your profile photo for an hour.', 'Speak like a news anchor until your next turn.', 'Show us the view out of your nearest window.',
    'Try to lick your elbow.', 'Do your best robot dance.', 'Balance something on your head for 30 seconds.', 'Narrate what you are doing like a nature documentary.', 'Read your last sent text out loud, with feeling.',
    'Hum a song and make everyone guess it.', 'Do a dramatic reading of a food label.', 'Pretend to be a waiter and take everyone\'s order.', 'Say something nice about everyone here.', 'Give a 30-second speech about why you love socks.',
    'Use a filter for the rest of the call.', 'Act out your favorite movie scene.', 'Laugh like a villain for 10 seconds.', 'Do your best runway walk.', 'Talk without closing your mouth for 30 seconds.'];
  const TRIVIA = [['How many hearts does an octopus have?', ['1', '2', '3', '4'], 2], ['What is the largest planet in our solar system?', ['Saturn', 'Jupiter', 'Neptune', 'Earth'], 1], ['Which country invented paper?', ['Egypt', 'Greece', 'China', 'India'], 2],
    ['How many bones does an adult human have?', ['186', '206', '226', '246'], 1], ['What is the fastest land animal?', ['Lion', 'Pronghorn', 'Horse', 'Cheetah'], 3], ['Which planet is known as the Red Planet?', ['Mars', 'Venus', 'Saturn', 'Jupiter'], 0],
    ['What is the hardest natural substance?', ['Gold', 'Iron', 'Diamond', 'Quartz'], 2], ['How many continents are there?', ['5', '6', '7', '8'], 2], ['What gas do plants take in?', ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Helium'], 1],
    ['Which ocean is the largest?', ['Atlantic', 'Indian', 'Arctic', 'Pacific'], 3], ['How many minutes are in a day?', ['1,240', '1,440', '1,640', '1,840'], 1], ['What is the smallest prime number?', ['0', '1', '2', '3'], 2],
    ['Which animal is known for changing color?', ['Chameleon', 'Frog', 'Iguana', 'Gecko'], 0], ['What is the capital of Japan?', ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], 2], ['How many legs does a spider have?', ['6', '8', '10', '12'], 1],
    ['Which is the longest river in the world?', ['Amazon', 'Nile', 'Yangtze', 'Mississippi'], 1], ['What do bees make?', ['Milk', 'Silk', 'Honey', 'Wax only'], 2], ['How many players are on a soccer team on the field?', ['9', '10', '11', '12'], 2],
    ['What is frozen water called?', ['Steam', 'Ice', 'Mist', 'Dew'], 1], ['Which planet has the most moons?', ['Earth', 'Mars', 'Saturn', 'Venus'], 2], ['What is the main language of Brazil?', ['Spanish', 'Portuguese', 'French', 'English'], 1],
    ['How many sides does a hexagon have?', ['5', '6', '7', '8'], 1], ['What is the tallest animal?', ['Elephant', 'Giraffe', 'Horse', 'Camel'], 1], ['Which instrument has 88 keys?', ['Guitar', 'Violin', 'Piano', 'Harp'], 2],
    ['What color are a flamingo\'s feathers from its food?', ['Blue', 'Pink', 'Green', 'Yellow'], 1], ['Which is the closest star to Earth?', ['Polaris', 'Sirius', 'The Sun', 'Vega'], 2], ['How many days are in a leap year?', ['364', '365', '366', '367'], 2],
    ['What is the largest mammal?', ['Elephant', 'Blue whale', 'Giraffe', 'Hippo'], 1], ['Which metal is liquid at room temperature?', ['Iron', 'Mercury', 'Silver', 'Lead'], 1], ['How many hours are in a week?', ['148', '158', '168', '178'], 2]];
  const GAMES = { ttt: 'Tic-tac-toe', c4: 'Four in a Row', wyr: 'Would You Rather', tod: 'Truth or Dare', triv: 'Trivia' };
  const games = new Map();
  const pickN = n => Math.floor(Math.random() * n);
  function startGame(g) {
    $('#gamesheet').hidden = true; const id = uid();
    const m = { t: 'game', id, g, by: meId() };
    if (g === 'wyr') m.q = pickN(WYR.length); if (g === 'triv') m.q = pickN(TRIVIA.length);
    if (!sendX(m)) return; showGame(m, true, null);
  }
  document.querySelectorAll('#gamesheet [data-game]').forEach(b => b.addEventListener('click', () => startGame(b.dataset.game)));
  function showGame(m, mine, L) {
    const g = m.g, li = xCard('game g-' + g, mine, L), G = { g, by: m.by, q: m.q, li, id: m.id };
    games.set(m.id, G);
    li.append(el('div', 'xtag', T(GAMES[g])));
    if (g === 'ttt' || g === 'c4') {
      const W2 = g === 'ttt' ? 3 : 7, H2 = g === 'ttt' ? 3 : 6;
      Object.assign(G, { W: W2, H: H2, cells: Array(W2 * H2).fill(null), p1: m.by, p2: null, turn: m.by, over: false });
      G.status = el('b', 'xq', ''); li.append(G.status);
      const board = el('div', 'gboard ' + g); board.style.gridTemplateColumns = `repeat(${W2},1fr)`; li.append(board);
      G.btns = G.cells.map((_, i) => { const b = el('button', 'gcell'); b.type = 'button'; b.addEventListener('click', () => playMove(G, g === 'ttt' ? i : i % W2, meId(), true)); board.append(b); return b; });
      drawBoard(G);
    } else if (g === 'wyr') {
      const [a, b] = WYR[m.q] || WYR[0]; G.votes = new Map();
      li.append(el('b', 'xq', T('Would you rather…')));
      G.rows = [a, b].map((txt, i) => { const bt = el('button', 'pollopt'); bt.type = 'button'; const bar = el('span', 'pollbar'), tx = el('span', 'polltx', T(txt)), ct = el('span', 'pollct', '');
        bt.append(bar, tx, ct); bt.addEventListener('click', () => { if (G.votes.has(meId())) return; G.votes.set(meId(), i); sendX({ t: 'gmove', id: m.id, i }); drawWyr(G); }); li.append(bt); return { bt, bar, ct }; });
      G.foot = el('small', 'xfoot', ''); li.append(G.foot); drawWyr(G); addAgain(G);
    } else if (g === 'tod') {
      li.append(el('b', 'xq', T('Truth or dare?')));
      G.out = el('p', 'gprompt', T('Anyone can pick.')); const row = el('div', 'grow2');
      for (const [k, label] of [['t', 'Truth'], ['d', 'Dare']]) { const b = el('button', 'gpick ' + k, T(label)); b.type = 'button'; b.addEventListener('click', () => { const n = pickN(k === 't' ? TRUTH.length : DARE.length); sendX({ t: 'gmove', id: m.id, k, n }); todPick(G, meId(), k, n); }); row.append(b); }
      li.append(row, G.out);
    } else if (g === 'triv') {
      const [q, ans, right] = TRIVIA[m.q] || TRIVIA[0]; Object.assign(G, { ans, right, picks: new Map() });
      li.append(el('b', 'xq', T(q)));
      G.rows = ans.map((txt, i) => { const b = el('button', 'pollopt trivopt'); b.type = 'button'; b.append(el('span', 'polltx', T(txt)), el('span', 'pollct', ''));
        b.addEventListener('click', () => { if (G.picks.has(meId())) return; G.picks.set(meId(), i); sendX({ t: 'gmove', id: m.id, i }); drawTriv(G); }); li.append(b); return b; });
      G.foot = el('small', 'xfoot', T('Pick an answer to see who got it right.')); li.append(G.foot); addAgain(G);
    }
    scrollChat();
  }
  function addAgain(G) { const b = el('button', 'gagain', T(G.g === 'ttt' || G.g === 'c4' ? 'Play again' : 'Next question')); b.type = 'button'; b.addEventListener('click', () => startGame(G.g)); G.li.append(b); G.again = b; }
  // board games: whoever started goes first; the next person to move is the other player
  function playMove(G, i, who, mine) {
    if (G.over) return;
    if (who === G.p1 && G.turn !== G.p1) return;
    if (who !== G.p1) { if (G.p2 && who !== G.p2) return; if (G.turn === G.p1) return; }
    let cell = i;
    if (G.g === 'c4') { cell = -1; for (let r = G.H - 1; r >= 0; r--) if (!G.cells[r * G.W + i]) { cell = r * G.W + i; break; } if (cell < 0) return; }
    else if (G.cells[cell]) return;
    if (who !== G.p1 && !G.p2) G.p2 = who;
    G.cells[cell] = who === G.p1 ? 1 : 2; G.turn = who === G.p1 ? (G.p2 || '?') : G.p1;
    if (mine) sendX({ t: 'gmove', id: G.id, i });
    const w = winner(G); if (w || G.cells.every(Boolean)) { G.over = true; G.win = w; if (!G.again) addAgain(G); }
    drawBoard(G);
  }
  function winner(G) {
    const n = G.g === 'ttt' ? 3 : 4, at = (r, c) => r >= 0 && r < G.H && c >= 0 && c < G.W ? G.cells[r * G.W + c] : null;
    for (let r = 0; r < G.H; r++) for (let c = 0; c < G.W; c++) { const v = at(r, c); if (!v) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { let k = 1; while (k < n && at(r + dr * k, c + dc * k) === v) k++; if (k === n) return v; } }
    return 0;
  }
  function drawBoard(G) {
    const mark = G.g === 'ttt' ? ['', '✕', '◯'] : ['', '', ''];
    G.btns.forEach((b, i) => { const v = G.cells[i]; b.textContent = mark[v || 0]; b.className = 'gcell' + (v ? ' p' + v : ''); });
    const p2 = G.p2 ? whoName(G.p2) : T('the next player');
    const wid = G.win === 1 ? G.p1 : G.p2, tid = G.turn === G.p1 ? G.p1 : G.p2;
    if (G.over) G.status.textContent = !G.win ? T("It's a tie!") : wid === meId() ? T('You win!') : T('{0} wins!', whoName(wid));
    else G.status.textContent = tid === meId() ? T('Your turn') : tid ? T("{0}'s turn", whoName(tid)) : T("{0}'s turn", p2);
  }
  function drawWyr(G) { const n = G.votes.size, c = [0, 0]; for (const v of G.votes.values()) c[v]++; const mine = G.votes.get(meId());
    G.rows.forEach((r, i) => { const pct = n ? Math.round(c[i] / n * 100) : 0; r.bar.style.width = (mine == null ? 0 : pct) + '%'; r.ct.textContent = mine == null ? '' : pct + '%'; r.bt.classList.toggle('picked', mine === i); });
    G.foot.textContent = n === 1 ? T('1 vote') : T('{0} votes', n); }
  function todPick(G, who, k, n) { const txt = k === 't' ? TRUTH[n] : DARE[n]; if (!txt) return; G.out.textContent = ''; G.out.append(el('b', '', who === meId() ? T(k === 't' ? 'You picked Truth' : 'You picked Dare') : T(k === 't' ? '{0} picked Truth' : '{0} picked Dare', whoName(who))), document.createElement('br'), T(txt)); scrollChat(); }
  function drawTriv(G) {
    const mine = G.picks.get(meId());
    G.rows.forEach((b, i) => { const who = [...G.picks].filter(([, v]) => v === i).map(([id]) => whoName(id)); b.lastChild.textContent = mine == null ? '' : who.join(', ');
      b.classList.toggle('right', mine != null && i === G.right); b.classList.toggle('wrong', mine === i && i !== G.right); });
    if (mine != null) G.foot.textContent = mine === G.right ? T('You got it!') : T('Not quite. The answer is {0}.', T(G.ans[G.right]));
  }
  function gotGame(L, m) { if (!firstTime(L, m.id) || !GAMES[m.g]) return; const g = { t: 'game', id: String(m.id).slice(0, 40), g: m.g, by: L.id, q: +m.q || 0 }; showGame(g, false, L); messageAlert(); }
  function gotGameMove(L, m) {
    const G = games.get(String(m.id)); if (!G) return;
    if (G.g === 'ttt' || G.g === 'c4') { const i = +m.i; if (i >= 0 && i < (G.g === 'ttt' ? 9 : 7)) playMove(G, i, L.id, false); }
    else if (G.g === 'wyr') { const i = +m.i; if (i === 0 || i === 1) { G.votes.set(L.id, i); drawWyr(G); } }
    else if (G.g === 'tod') { if (m.k === 't' || m.k === 'd') todPick(G, L.id, m.k, +m.n || 0); }
    else if (G.g === 'triv') { const i = +m.i; if (i >= 0 && i < 4) { G.picks.set(L.id, i); drawTriv(G); } }
  }

  // ---------- view-once photos ----------
  // The photo is shrunk, sent in pieces and kept only in memory. It opens once, then it's gone from both screens.
  const vo = new Map(), voIn = new Map();
  const voPick = document.createElement('input'); voPick.type = 'file'; voPick.id = 'vopick'; voPick.accept = 'image/*'; voPick.hidden = true; document.body.append(voPick);
  voPick.addEventListener('change', async () => {
    const f = voPick.files && voPick.files[0]; voPick.value = ''; if (!f) return;
    let data; try { const bmp = await createImageBitmap(f), sc = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); data = c.toDataURL('image/jpeg', 0.72); } catch (_) { note(T("Couldn't open that photo. Try another one."), 'warn'); return; }
    const id = uid(), P2 = 24000, n = Math.ceil(data.length / P2); let sent = 0;
    for (const L of members()) if (live(L) && L.proto >= XP) { for (let i = 0; i < n; i++) sendTo(L, { t: 'vo', id, i, n, d: data.slice(i * P2, (i + 1) * P2) }); sent++; }
    if (!sent) { noteUpdate(T('The other person needs to update Telegrf for this.')); return; }
    const li = xCard('vocard', true); li.append(voIcon(), el('div', 'votx', '')); li.lastChild.append(el('b', '', T('View-once photo')), el('small', '', T('Sent. It disappears after it is opened.')));
    vo.set(id, { li, mine: true });
  });
  function voIcon() { const s = el('span', 'voic'); s.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/><text x="12" y="16.5" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">1</text></svg>'; return s; }
  function gotVoPiece(L, m) {
    const id = String(m.id).slice(0, 40), n = Math.min(80, +m.n || 0), i = +m.i; if (!(n > 0 && i >= 0 && i < n) || typeof m.d !== 'string') return;
    const k = L.id + '/' + id; if (xSeen.has(k)) return;
    let r = voIn.get(k); if (!r) { r = { parts: new Array(n), got: 0 }; voIn.set(k, r); }
    if (!r.parts[i]) { r.parts[i] = m.d; r.got++; }
    if (r.got < n) return;
    voIn.delete(k); xSeen.add(k);
    const data = r.parts.join(''); if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data)) return;
    const li = xCard('vocard', false, L), tx = el('div', 'votx'); tx.append(el('b', '', T('View-once photo')), el('small', '', T('Tap to open. You can only see it once.')));
    li.append(voIcon(), tx); li.classList.add('tap'); const v = { li, data, from: L, id }; vo.set(k, v);
    li.addEventListener('click', () => openVo(k), { once: true });
    messageAlert(); notifyNew();
  }
  function openVo(k) {
    const v = vo.get(k); if (!v || !v.data) return;
    const view = $('#voview'), img = $('#voimg'); img.src = v.data; view.hidden = false;
    v.data = null; v.li.classList.remove('tap'); v.li.classList.add('used'); v.li.querySelector('small').textContent = T('Opened');
    sendTo(v.from, { t: 'voseen', id: v.id });
  }
  const closeVo = () => { const view = $('#voview'); view.hidden = true; $('#voimg').removeAttribute('src'); };
  $('#voclose').addEventListener('click', closeVo);
  $('#voview').addEventListener('contextmenu', e => e.preventDefault());
  function gotVoSeen(L, m) { const v = vo.get(String(m.id)); if (v && v.mine) { v.li.classList.add('used'); v.li.querySelector('small').textContent = T('Opened by {0}', nameOf(L)); } }

  // ---------- disappearing messages ----------
  // Anyone in the chat can set a timer; messages then vanish from every screen that long after they show up.
  let disap = 0;
  const DISAP = [[0, 'Off'], [30, '30 seconds'], [300, '5 minutes'], [3600, '1 hour']];
  const disapName = s => T((DISAP.find(d => d[0] === s) || DISAP[0])[1]);
  function setDisap(s, who) {
    disap = s; document.body.classList.toggle('disap', s > 0); const t = $('#mdisap'); if (t) t.classList.toggle('on', s > 0);
    sysLine(s ? T('{0} turned on disappearing messages: {1}', who, disapName(s)) : T('{0} turned off disappearing messages', who), true);
  }
  function openDisap() {
    const list = $('#disaplist'); list.innerHTML = '';
    for (const [s, name] of DISAP) { const b = el('button', 'disapopt' + (s === disap ? ' on' : ''), T(name)); b.type = 'button';
      b.addEventListener('click', () => { $('#disapsheet').hidden = true; if (s === disap) return; if (!sendX({ t: 'disap', s })) return; setDisap(s, T('You')); }); list.append(b); }
    xSheet('disapsheet');
  }
  function gotDisap(L, m) { const s = +m.s; if (!DISAP.some(d => d[0] === s) || s === disap) return; setDisap(s, nameOf(L)); }
  new MutationObserver(recs => {
    if (!disap) return;
    for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1 && (n.classList.contains('msg') || n.classList.contains('sender'))) {
      const ms = disap * 1000; setTimeout(() => { n.classList.add('vanish'); setTimeout(() => n.remove(), 500); }, ms);
    }
  }).observe(msgs, { childList: true });

  // ---------- where they live: the paperclip menu and the More sheet ----------
  $('#attvo').addEventListener('click', () => { $('#attmenu').hidden = true; voPick.click(); });
  $('#attpoll').addEventListener('click', () => { $('#attmenu').hidden = true; openPoll(); });
  $('#attgame').addEventListener('click', () => { $('#attmenu').hidden = true; xSheet('gamesheet'); });
  $('#mgames').addEventListener('click', () => { closeMore(); xSheet('gamesheet'); });
  // ---------- v99: game mode, a big shared board beside the call (games.js) ----------
  function gameFace() {
    const v = $('#gameface'), on = !$('#gamebox').hidden && !docWide.matches;
    let s = null;
    if (on && vid) for (const L of members()) { const p = vpeer(L); if (p && p.remote && p.remote.getVideoTracks().some(t => t.readyState === 'live')) { s = p.remote; break; } }
    if (v.srcObject !== s) { v.srcObject = s; if (s) v.play().catch(() => {}); }
    v.hidden = !s;
  }
  // v117: the music and video player
  if (window.TelegrfPlayer) TelegrfPlayer.init({
    T, note: (m, k, ms) => note(m, k, ms),
    canNote: () => chatReady(),
    sendNote: text => { if (!chatReady()) { note(T('Connect to someone to send a note.'), 'warn'); return false; } const keep = box.value; box.value = text; sendMessage(); const ok = !box.value; box.value = ok ? keep : keep; grow(); return ok; },
    save: async item => {
      try {
        const url = item.url || (item.load ? await item.load() : null); if (!url) return;
        const blob = await (await fetch(url)).blob();
        if (NATIVE) { const s = await nativeSavePhoto({ name: item.name, blob }); note(T('Saved to {0}.', s.location || T('Downloads'))); return; }
        const a = document.createElement('a'); a.href = url; a.download = item.name; document.body.append(a); a.click(); a.remove();
        note(T('Saved: "{0}".', item.name), null, 6000);
      } catch (_) { note(T("Couldn't save that file."), 'warn'); }
    }
  });
  // v107: Broadcast mode (TV-style graphics over Showtime or a video call)
  if (window.TelegrfBroadcast) TelegrfBroadcast.init({
    T, name: () => myName.trim(), isBiz: () => isBiz(), note: (m, k) => note(m, k),
    save: async (blob, name) => {
      if (NATIVE) { try { const s = await nativeSavePhoto({ name, blob }); note(T('Saved to {0}.', s.location || T('Downloads'))); } catch (_) { note(T("Couldn't save the recording."), 'warn'); } return; }
      const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 120000); note(T('Saved: "{0}".', name), null, 8000);
    },
    // closed captions for the show: everyone's voice, written out on this device, in the language they speak
    captions: (on, onLine, where) => {
      if (!on || !STT_OK) { if (on) note(T("Captions aren't available on this device."), 'warn'); return () => {}; }
      if (!sttReady) { sttPrepare(); note(T('Getting captions ready. The first time, it downloads about 75 MB.')); }
      const taps = new Map();
      const sync = () => {
        const want = [];
        if (where === 'active' && act && act.host) want.push({ id: 'me', s: act.local, who: '', lang: writeLang() });
        if (where === 'call' && vid) { want.push({ id: 'me', s: vid.local, who: meName(), lang: writeLang() }); for (const L of members()) { const s = capStreamOf(L); if (s) want.push({ id: L.id, s, who: nameOf(L), lang: L.lang && L.lang !== 'jam' ? L.lang : null }); } }
        for (const [id, t] of taps) if (!want.some(w => w.id === id && w.s === t.stream)) { t.stop(); taps.delete(id); }
        for (const w of want) if (!taps.has(w.id) && w.s && w.s.getAudioTracks().length) { try { taps.set(w.id, sttTap(w.s, a => sttCall(a, w.lang), t => onLine(t, want.length > 1 ? w.who : ''))); } catch (_) {} }
      };
      sync(); const iv = setInterval(sync, 2000);
      return () => { clearInterval(iv); for (const t of taps.values()) t.stop(); taps.clear(); };
    },
    callRecord: on => { if (on) { if (!callRec) recRequest(); } else if (callRec) recStopPressed(); },
    callRecState: () => !callRec || !callRec.host ? 'off' : callRec.state === 'on' ? 'on' : 'asking',
    callRecAt: () => callRec && callRec.at || 0
  });
  // Broadcast in a call: interviews and panels. Only the person who opens it sees the show.
  function bcCallOpen() {
    if (!window.TelegrfBroadcast || !TelegrfBroadcast.ok()) { note(T("This device can't make broadcasts."), 'warn'); return; }
    if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return; }
    if (!vid) { note(T('Turn on video first, then start a broadcast.'), 'warn'); return; }
    let s = TelegrfBroadcast.current();
    if (!s || s.where !== 'call') {
      s = TelegrfBroadcast.start({
        where: 'call', shape: store.get('cher-bc-shape') || (NATIVE || MOBILE_WEB ? 'v' : 'h'),
        sources: () => !vid ? [] : [{ id: 'me', stream: vid.local, name: meName(), me: true }].concat(members().map(L => ({ id: L.id, stream: (vpeer(L) || {}).remote, name: nameOf(L) }))),
        onShape: sh => { store.set('cher-bc-shape', sh); s.setShape(sh); }
      });
      $('#bcstage').innerHTML = ''; $('#bcstage').append(s.canvas);
    }
    $('#bcbox').hidden = false; $('#bcpill').hidden = true; document.body.classList.add('bcstudio');
  }
  function bcCallClose() {
    const s = window.TelegrfBroadcast && TelegrfBroadcast.current();
    if (s && s.where === 'call') { if (callRec && callRec.host) recStopPressed(); TelegrfBroadcast.stop(); }
    $('#bcbox').hidden = true; $('#bcpill').hidden = true; $('#bcstage').innerHTML = ''; document.body.classList.remove('bcstudio');
  }
  function bcCallCloseAsk() {
    if (callRec && callRec.host && callRec.state === 'on') askCard(T('Stop the broadcast?'), T('The recording stops and is saved on this device.'), [{ label: T('Keep going'), quiet: true }, { label: T('Stop'), danger: true, fn: bcCallClose }]);
    else bcCallClose();
  }
  $('#mbroadcast').addEventListener('click', () => { closeMore(); bcCallOpen(); });
  $('#bcctl').addEventListener('click', () => { const s = TelegrfBroadcast.current(); if (s) s.panel(); });
  $('#bcprm').addEventListener('click', () => { const s = TelegrfBroadcast.current(); if (!s) return; if (s.prompting()) s.promptClose(); else s.promptOpen(); });
  $('#bcmin').addEventListener('click', () => { $('#bcbox').hidden = true; $('#bcpill').hidden = false; document.body.classList.remove('bcstudio'); const s = TelegrfBroadcast.current(); if (s) s.panelClose(); });
  $('#bcpillgo').addEventListener('click', bcCallOpen);
  $('#bcx').addEventListener('click', bcCallCloseAsk);
  $('#bcpillx').addEventListener('click', bcCallCloseAsk);
  setInterval(() => { const on = !!(callRec && callRec.host && callRec.state === 'on' && callRec.bc); $('#bcrecdot').hidden = !on; }, 1000);
  // v106: offline walkie-talkie (Android app only: phone to phone over Bluetooth and Wi-Fi, no internet)
  const OFFLINE_OK = (NATIVE && cap.getPlatform && cap.getPlatform() === 'android') || !!window.__nearbyMock;
  if (window.TelegrfOffline) {
    TelegrfOffline.init({
      T, name: () => myName.trim(),
      setName: v => { myName = v; store.set('cher-name', v); $('#myname').value = v; try { sendProfile(false); } catch (_) {} renderMe(); },
      note: (m, k) => note(m, k),
      vibrate: p => { if (NATIVE) nat('vibrate', { pattern: Array.isArray(p) ? p : [p] }).catch(() => {}); else if (navigator.vibrate) navigator.vibrate(p); },
      awake: on => { if (NATIVE) nat('keepAwake', { on }).catch(() => {}); }
    });
    $('#offcard').hidden = !OFFLINE_OK;
    $('#offopen').addEventListener('click', () => TelegrfOffline.open());
  }
  if (window.TelegrfGames) TelegrfGames.init({
    T, meId,
    nameOf: id => { const L = links.get(id); return L ? nameOf(L) : T('Someone'); },
    sendAll: m => sendAll(m, GAME_PROTO),
    sendTo: (id, m) => { const L = links.get(id); if (L && live(L)) sendTo(L, m); },
    people: () => members().filter(L => L.proto >= GAME_PROTO).map(L => ({ id: L.id, name: nameOf(L) })),
    canPlay() {
      if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return false; }
      const ok = members().filter(L => L.proto >= GAME_PROTO);
      if (ok.length < members().length) noteUpdate(ok.length ? T('Some people need the latest Telegrf to play.') : T('Everyone in the call needs the latest Telegrf for game mode.'));
      return ok.length > 0;
    },
    notify: msg => sysLine(msg, true),
    layout(on, pill) {
      document.body.classList.toggle('gameon', on); document.body.classList.toggle('gamewide', on && docWide.matches);
      $('#gamepill').hidden = !(pill && inSession); $('#gamepilln').textContent = TelegrfGames.title() || T('Game');
      if (on && docs.size && !docMin) { docMin = true; renderDocs(); }
      gameFace();
    },
    content: { WYR, TRUTH, DARE, TRIVIA },
  });
  const openGames = () => { if (window.TelegrfGames) TelegrfGames.open(); };
  $('#mgamemode').addEventListener('click', () => { closeMore(); openGames(); });
  $('#gamebig').addEventListener('click', () => { $('#gamesheet').hidden = true; openGames(); });
  $('#gamepillgo').addEventListener('click', () => { if (window.TelegrfGames) TelegrfGames.reopen(); });
  $('#gamepillx').addEventListener('click', () => { if (window.TelegrfGames) TelegrfGames.close(); });
  $('#mpoll').addEventListener('click', () => { closeMore(); openPoll(); });
  $('#mdisap').addEventListener('click', () => { closeMore(); openDisap(); });
  function xReset() { polls.clear(); games.clear(); vo.clear(); voIn.clear(); if (disap) { disap = 0; document.body.classList.remove('disap'); const t = $('#mdisap'); if (t) t.classList.remove('on'); } }

  // ======================= v70: call tools: share screen, voice changer, draw on screen, watch together =======================

  // ---------- voice changer: your voice goes through a small sound processor on this phone before it's sent ----------
  const VOICES = ['Normal', 'Chipmunk', 'Deep', 'Robot', 'Alien', 'Echo'];
  let voice = 0, voiceMod = null;
  const VOICE_OK = !!(window.AudioWorkletNode && window.AudioContext);
  const VOICE_CODE = `class TgVoice extends AudioWorkletProcessor {
    constructor() { super(); this.mode = 0; this.port.onmessage = e => { this.mode = e.data | 0; };
      this.N = 8192; this.b = new Float32Array(this.N); this.w = 0; this.ph = 0; this.t = 0; this.e = new Float32Array(16384); this.ew = 0; }
    rd(d) { const N = this.N; let p = this.w - d; while (p < 0) p += N; const i = Math.floor(p), f = p - i; return this.b[i % N] * (1 - f) + this.b[(i + 1) % N] * f; }
    process(ins, outs) {
      const x = ins[0] && ins[0][0], o = outs[0] && outs[0][0]; if (!o) return true; if (!x) { o.fill(0); return true; }
      const m = this.mode, ratio = [1, 1.6, 0.7, 1, 1.32, 1][m] || 1, ring = [0, 0, 0, 52, 210, 0][m] || 0, win = 1400, sr = sampleRate;
      for (let k = 0; k < x.length; k++) {
        let y = x[k];
        this.b[this.w] = y;
        if (ratio !== 1) {
          this.ph += (1 - ratio) / win; if (this.ph >= 1) this.ph -= 1; if (this.ph < 0) this.ph += 1;
          const p2 = (this.ph + 0.5) % 1; y = this.rd(this.ph * win + 1) * Math.sin(Math.PI * this.ph) + this.rd(p2 * win + 1) * Math.sin(Math.PI * p2);
        }
        if (ring) { const r = Math.sin(2 * Math.PI * ring * this.t / sr); y = m === 3 ? y * r * 1.6 : y * (0.55 + 0.45 * r); }
        if (m === 5) { const E = this.e, n = E.length, d = Math.floor(sr * 0.22) % n; let q = this.ew - d; if (q < 0) q += n; const echo = E[q]; E[this.ew] = y + echo * 0.45; this.ew = (this.ew + 1) % n; y = y + echo * 0.6; }
        o[k] = Math.max(-1, Math.min(1, y));
        this.w = (this.w + 1) % this.N; this.t++;
      }
      return true;
    }
  }
  registerProcessor('tg-voice', TgVoice);`;
  let voiceAC = null;
  async function voiceReady() {
    const ac = audioCtx(); if (!ac || !VOICE_OK) return null;
    if (!voiceMod) voiceMod = ac.audioWorklet.addModule(URL.createObjectURL(new Blob([VOICE_CODE], { type: 'text/javascript' }))).then(() => (voiceAC = ac), () => null);
    return voiceMod;
  }
  const voiceNodes = new Set();
  // Put a microphone track through the voice processor; the new track stops the real microphone when it stops.
  function voiceWrap(track) {
    const ac = voiceAC; if (!track || !voice || !ac) return track;
    try {
      const src = ac.createMediaStreamSource(new MediaStream([track])), node = new AudioWorkletNode(ac, 'tg-voice'), out = ac.createMediaStreamDestination();
      node.port.postMessage(voice); src.connect(node); node.connect(out);
      const t2 = out.stream.getAudioTracks()[0], stop = t2.stop.bind(t2), rec = { node, src };
      voiceNodes.add(rec);
      t2._raw = track; t2.stop = () => { stop(); try { track.stop(); src.disconnect(); node.disconnect(); } catch (_) {} voiceNodes.delete(rec); };
      return t2;
    } catch (_) { return track; }
  }
  function voiceStream(s) { const a = s && s.getAudioTracks()[0]; if (!a || !voice) return s; const w = voiceWrap(a); if (w !== a) { s.removeTrack(a); s.addTrack(w); } return s; }
  async function setVoice(i) {
    const was = voice; voice = i; for (const r of voiceNodes) r.node.port.postMessage(i);
    $('#mvoice').classList.toggle('on', i > 0);
    // In a video call the microphone is already open: switch it over now.
    if (vid && vid.local && ((!was && i) || (was && !i))) {
      const cur = vid.local.getAudioTracks()[0]; if (!cur) return;
      const raw = cur._raw || cur, next = i ? voiceWrap(raw) : raw;
      if (next === cur) return;
      next.enabled = cur.enabled; await replaceAll('audio', next);
      vid.local.removeTrack(cur); vid.local.addTrack(next);
      if (cur._raw) { cur._raw = null; const s2 = cur.stop; try { s2.call(cur); } catch (_) {} }
    }
    if (act && act.host && act.local) {
      const cur = act.local.getAudioTracks()[0]; if (!cur) return;
      const raw = cur._raw || cur, next = i ? voiceWrap(raw) : raw; if (next === cur) return;
      for (const call of act.calls.values()) { const s = callSender(call, 'audio'); if (s) await s.replaceTrack(next).catch(() => {}); }
      act.local.removeTrack(cur); act.local.addTrack(next);
    }
  }
  function openVoice() {
    const list = $('#voicelist'); list.innerHTML = '';
    VOICES.forEach((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'disapopt' + (i === voice ? ' on' : ''); b.textContent = T(name);
      b.addEventListener('click', async () => { $('#voicesheet').hidden = true; await voiceReady(); await setVoice(i); note(i ? T('Your voice: {0}', T(name)) : T('Your voice is back to normal.')); }); list.append(b); });
    $('#voicesheet').hidden = false;
  }

  // ---------- share your screen (computers; most phones can't share their screen from a browser) ----------
  const SHARE_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !NATIVE;
  let sharing = null;
  async function shareScreen() {
    if (sharing) { stopShare(); return; }
    if (!vid) { await startVideo(); if (!vid) return; }
    let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false }); } catch (_) { return; }
    const scr = s.getVideoTracks()[0]; if (!scr || !vid) { s.getTracks().forEach(t => t.stop()); return; }
    try { scr.contentHint = 'detail'; } catch (_) {}
    sharing = { track: scr, hadCam: vid.cam, facing: vid.facing };
    await replaceAll('video', scr);
    vid.local.getVideoTracks().forEach(t => { t.stop(); vid.local.removeTrack(t); });
    vid.local.addTrack(scr); vid.cam = true; fxOff();
    scr.addEventListener('ended', () => { if (sharing && sharing.track === scr) stopShare(); });
    sendAll({ t: 'share', on: 1 }, XP2); sendVidState(); renderVideo();
    $('#mshare').classList.add('on'); sysLine(T('You are sharing your screen.'), true);
  }
  async function stopShare() {
    const sh = sharing; if (!sh) return; sharing = null; $('#mshare').classList.remove('on');
    sendAll({ t: 'share', on: 0 }, XP2);
    if (!vid) { sh.track.stop(); return; }
    let next = null;
    if (sh.hadCam) { try { const s = fxCam(await navigator.mediaDevices.getUserMedia({ video: camConstraints(sh.facing || 'user') })); next = s.getVideoTracks()[0]; } catch (_) {} }
    if (!next) next = blankVideoTrack();
    if (!vid) { if (next) next.stop(); sh.track.stop(); return; }
    await replaceAll('video', next);
    vid.local.getVideoTracks().forEach(t => { t.stop(); vid.local.removeTrack(t); }); if (next) vid.local.addTrack(next);
    vid.cam = !!(sh.hadCam && next); sendVidState(); renderVideo(); sysLine(T('You stopped sharing your screen.'), true);
  }
  function gotShare(L, m) {
    L.sharing = !!m.on; sysLine(m.on ? T('{0} is sharing their screen.', nameOf(L)) : T('{0} stopped sharing their screen.', nameOf(L)), true);
    const p = vpeer(L); document.querySelectorAll('video').forEach(v => { if (p && v.srcObject === p.remote) v.classList.toggle('screen', !!m.on); });
    setTimeout(() => { const p2 = vpeer(L); document.querySelectorAll('video').forEach(v => { if (p2 && v.srcObject === p2.remote) v.classList.toggle('screen', !!L.sharing); }); }, 800);
  }

  // ---------- draw on each other's screen: doodles show up for everyone and fade after a few seconds ----------
  const INK = ['#ff3b5c', '#ffd60a', '#2ee6a6', '#3da5ff', '#ffffff'];
  const ink = $('#inklayer'), ig = ink.getContext('2d');
  let inking = false, inkColor = 0, strokes = new Map(), inkRaf = 0;
  function inkSize() { const d = Math.min(2, devicePixelRatio || 1); ink.width = innerWidth * d; ink.height = innerHeight * d; ig.setTransform(d, 0, 0, d, 0, 0); }
  function inkDraw() {
    inkRaf = 0; ig.clearRect(0, 0, innerWidth, innerHeight); const now = performance.now(); let any = false;
    ig.lineCap = 'round'; ig.lineJoin = 'round';
    for (const [k, s] of strokes) {
      const age = s.done ? now - s.done : 0, a = s.done ? Math.max(0, 1 - Math.max(0, age - 2500) / 1500) : 1;
      if (a <= 0) { strokes.delete(k); continue; } any = true;
      ig.globalAlpha = a; ig.strokeStyle = INK[s.c] || INK[0]; ig.lineWidth = 6; ig.shadowColor = 'rgba(0,0,0,.35)'; ig.shadowBlur = 4;
      ig.beginPath(); for (let i = 0; i < s.p.length; i += 2) { const x = s.p[i] / 1000 * innerWidth, y = s.p[i + 1] / 1000 * innerHeight; i ? ig.lineTo(x, y) : ig.moveTo(x, y); } ig.stroke();
    }
    ig.globalAlpha = 1; ink.hidden = !any && !inking;
    if (any) inkRaf = requestAnimationFrame(inkDraw);
  }
  const inkKick = () => { if (ink.width !== Math.round(innerWidth * Math.min(2, devicePixelRatio || 1))) inkSize(); ink.hidden = false; if (!inkRaf) inkRaf = requestAnimationFrame(inkDraw); };
  function setInking(on) {
    inking = on; document.body.classList.toggle('inking', on); $('#inkbar').hidden = !on; $('#mdraw').classList.toggle('on', on);
    if (on) { inkSize(); inkKick(); } else inkKick();
  }
  let mine2 = null, inkSent = 0;
  const pt = e => [Math.round(e.clientX / innerWidth * 1000), Math.round(e.clientY / innerHeight * 1000)];
  ink.addEventListener('pointerdown', e => { if (!inking) return; e.preventDefault(); ink.setPointerCapture(e.pointerId); mine2 = { id: uid(), c: inkColor, p: pt(e), sent: 0 }; strokes.set('me/' + mine2.id, mine2); inkKick(); });
  ink.addEventListener('pointermove', e => { if (!mine2) return; mine2.p.push(...pt(e)); inkKick(); const now = performance.now(); if (now - inkSent > 50) { inkSent = now; flushInk(false); } });
  const endInk = () => { if (!mine2) return; flushInk(true); mine2.done = performance.now(); mine2 = null; inkKick(); };
  ink.addEventListener('pointerup', endInk); ink.addEventListener('pointercancel', endInk);
  function flushInk(end) { const s = mine2; if (!s) return; const p = s.p.slice(s.sent); if (!p.length && !end) return; s.sent = s.p.length; sendAll({ t: 'ink', s: s.id, c: s.c, p, e: end ? 1 : 0 }, XP2); }
  function gotInk(L, m) {
    const k = L.id + '/' + String(m.s).slice(0, 20); let s = strokes.get(k);
    if (!s) { s = { c: Math.max(0, Math.min(INK.length - 1, +m.c || 0)), p: [] }; strokes.set(k, s); }
    if (Array.isArray(m.p)) for (const v of m.p.slice(0, 600)) s.p.push(Math.max(0, Math.min(1000, +v || 0)));
    if (m.e) s.done = performance.now(); inkKick();
  }
  INK.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'inkdot' + (i ? '' : ' on'); b.style.background = c; b.setAttribute('aria-label', T('Color')); b.addEventListener('click', () => { inkColor = i; document.querySelectorAll('.inkdot').forEach((x, j) => x.classList.toggle('on', j === i)); }); $('#inkcolors').append(b); });
  $('#inkdone').addEventListener('click', () => setInking(false));
  addEventListener('resize', () => { if (!ink.hidden) inkSize(); });

  // ---------- watch or listen together: play a video or song from your phone, streamed live to everyone ----------
  const CAPTURE_OK = !!(HTMLMediaElement.prototype.captureStream || HTMLMediaElement.prototype.mozCaptureStream);
  let watch = null;   // { host, el, stream, calls: Map, L }
  const wPick = document.createElement('input'); wPick.type = 'file'; wPick.id = 'watchpick'; wPick.accept = 'video/*,audio/*'; wPick.hidden = true; document.body.append(wPick);
  wPick.addEventListener('change', () => { const f = wPick.files && wPick.files[0]; wPick.value = ''; if (f) startWatch(f); });
  function startWatch(f) {
    if (watch) stopWatch(true);
    const v = $('#watchvid'); v.srcObject = null; v.src = URL.createObjectURL(f); v.muted = false; v.controls = true;
    $('#watchname').textContent = f.name.replace(/\.[^.]+$/, '').slice(0, 60); $('#watchwho').textContent = T('You are sharing this with everyone in the call.');
    $('#watchbox').hidden = false; $('#watchbox').classList.toggle('audio', /^audio\//.test(f.type));
    watch = { host: true, el: v, calls: new Map(), url: v.src };
    v.play().catch(() => {});
    const go = () => {
      if (!watch || !watch.host) return;
      let s; try { s = v.captureStream ? v.captureStream() : v.mozCaptureStream(); } catch (_) { note(T("This browser can't share videos. Try Chrome."), 'warn'); stopWatch(true); return; }
      watch.stream = s;
      for (const L of members()) if (live(L) && L.proto >= XP2) { try { const c = pcFor(L).call(L.id, s, { metadata: { cher: 'watch', name: $('#watchname').textContent, audio: $('#watchbox').classList.contains('audio') ? 1 : 0 } }); if (c) watch.calls.set(L.id, c); } catch (_) {} }
      sysLine(T('You started sharing "{0}".', $('#watchname').textContent), true);
    };
    if (v.readyState >= 2) go(); else v.addEventListener('loadeddata', go, { once: true });
    $('#mwatch').classList.add('on');
  }
  function stopWatch(quiet) {
    const w = watch; if (!w) return; watch = null; $('#mwatch').classList.remove('on');
    if (w.host) { for (const c of w.calls.values()) { try { c.close(); } catch (_) {} } sendAll({ t: 'watchend' }, XP2); if (w.url) URL.revokeObjectURL(w.url); }
    else if (w.call) { try { w.call.close(); } catch (_) {} }
    const v = $('#watchvid'); v.pause(); v.removeAttribute('src'); v.srcObject = null; v.load();
    $('#watchbox').hidden = true;
    if (!quiet && w.host) sysLine(T('You stopped sharing.'), true);
  }
  function gotWatchCall(L, call) {
    if (watch && watch.host) { try { call.close(); } catch (_) {} return; }
    if (watch && watch.call) { try { watch.call.close(); } catch (_) {} }
    watch = { host: false, call, L };
    call.answer();
    call.on('stream', s => {
      if (!watch || watch.call !== call) return;
      const v = $('#watchvid'); v.removeAttribute('src'); v.controls = false; v.srcObject = s; v.play().catch(() => { $('#soundon').hidden = false; });
      $('#watchname').textContent = String((call.metadata && call.metadata.name) || '').slice(0, 60) || T('Video');
      $('#watchwho').textContent = T('{0} is sharing this with you.', nameOf(L));
      $('#watchbox').classList.toggle('audio', !!(call.metadata && call.metadata.audio)); $('#watchbox').hidden = false;
    });
    call.on('close', () => { if (watch && watch.call === call) stopWatch(true); });
  }
  function gotWatchEnd(L) { if (watch && !watch.host && watch.L === L) { stopWatch(true); sysLine(T('{0} stopped sharing.', nameOf(L)), true); } }
  // someone new joins while you're sharing: send it to them too
  function watchJoin(L) { if (watch && watch.host && watch.stream && !watch.calls.has(L.id) && live(L) && L.proto >= XP2) { try { const c = pcFor(L).call(L.id, watch.stream, { metadata: { cher: 'watch', name: $('#watchname').textContent, audio: $('#watchbox').classList.contains('audio') ? 1 : 0 } }); if (c) watch.calls.set(L.id, c); } catch (_) {} } }
  $('#watchclose').addEventListener('click', () => { if (watch && !watch.host) { $('#watchbox').hidden = true; return; } stopWatch(false); });

  // ---------- in the More sheet ----------
  const XP2 = 20;
  $('#mshare').hidden = !SHARE_OK; $('#mvoice').hidden = !VOICE_OK; $('#mwatch').hidden = !CAPTURE_OK;
  $('#mshare').addEventListener('click', () => { closeMore(); shareScreen(); });
  $('#mvoice').addEventListener('click', () => { closeMore(); openVoice(); });
  $('#mdraw').addEventListener('click', () => { closeMore(); setInking(!inking); });
  $('#mwatch').addEventListener('click', () => { closeMore(); if (watch && watch.host) stopWatch(false); else wPick.click(); });
  function callToolsReset() { if (sharing) { try { sharing.track.stop(); } catch (_) {} sharing = null; $('#mshare').classList.remove('on'); } if (inking) setInking(false); strokes.clear(); if (watch) stopWatch(true); try { docsReset(); } catch (_) {} }

  // ======================= v84: show a document during a call =======================
  // Lab results, homework, a contract, slides, or a blank page to work on together. The person showing a file turns
  // each page into a picture on their own device and sends the pictures straight to everyone in the call. Nothing is
  // uploaded and nothing is saved: pages and marks live in memory and vanish when they stop showing it or the call
  // ends. Everyone sees the same page; anyone can turn pages, point, highlight, draw, type, erase and undo.
  const DOC_PROTO = 21, DOC_MAX_PAGES = 40, DOC_PIECE = 24000;
  const PDFJS = { lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs', worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs' };
  const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
  const DOC_COLORS = ['#ff3b5c', '#3da5ff', '#2ee6a6', '#ffb020', '#c06bff', '#ff7ad9'];   // people's pointers
  const DOC_INKS = ['#e11d48', '#1d4ed8', '#111827', '#15803d', '#ea580c', '#7c3aed'];    // pen and text: red, blue, black, green, orange, purple
  // v96: the chalkboard: chalk colors, and everything bigger so a class can read it without zooming
  const BOARD_PROTO = 27, DOC_CHALK = ['#f8f9f2', '#ffe066', '#ff8fab', '#74c0fc', '#8ce99a', '#ffa94d'];
  const DOC_SZ_BOARD = { pen: [0.0035, 0.006, 0.011], mark: [0.02, 0.032, 0.05], text: [0.03, 0.044, 0.064] };
  const BOARD_FONT = '"Chalkboard SE","Segoe Print","Comic Sans MS",system-ui,sans-serif', DOC_FONT = 'system-ui, -apple-system, sans-serif';
  const docFont = d => d && d.board ? BOARD_FONT : DOC_FONT;
  const DOC_HL = [[255, 214, 10], [74, 222, 128], [244, 114, 182], [96, 165, 250]];        // highlighter: yellow, green, pink, blue
  // v95: three sizes for the pen, the highlighter and typing (share of the page width, smallest in pixels)
  const DOC_SZ = { pen: [0.0028, 0.005, 0.0095], mark: [0.014, 0.024, 0.04], text: [0.022, 0.03, 0.042] }, DOC_SZMIN = { pen: [1.5, 2.5, 4], mark: [6, 10, 14], text: [10, 12, 15] };
  const docs = new Map();            // ownerPeerId/docId -> doc
  const docPtrs = new Map();         // who -> { k, p, x, y, at, color, name }
  // Marks are keyed 'me/<id>' for mine and '<peerId>/<id>' for everyone else's.
  const docUndo = [], docRedo = [];   // v119: Redo puts back what Undo took away
  const docDid = a => { docUndo.push(a); docRedo.length = 0; };
  const docUndoX = [];                // { k, add: [markKey] } or { k, back: [[markKey, mark]] }
  let docLay = [];                   // keys on screen (one, or two side by side); the same for everyone
  let docTool = matchMedia('(pointer:fine)').matches ? 'point' : 'none';
  let docInk = 0, docMin = false, docViewEls = [], docRaf = 0, pdfjs = null, docEditing = null, docBlanks = 0, docSig = null;
  const docBox = $('#docbox'), docViews = $('#docviews'), docTabs = $('#doctabs');
  const docWide = matchMedia('(min-width: 760px)');
  docWide.addEventListener('change', () => { if (window.TelegrfGames && TelegrfGames.visible()) document.body.classList.toggle('gamewide', docWide.matches); try { gameFace(); } catch (_) {} });
  const docColor = id => { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0; return DOC_COLORS[Math.abs(h) % DOC_COLORS.length]; };
  const c1000 = v => Math.max(0, Math.min(1000, Math.round(+v || 0)));
  const inkOf = i => DOC_INKS[(+i | 0) >= 0 && (+i | 0) < DOC_INKS.length ? +i | 0 : 0];
  const hlOf = i => DOC_HL[(+i | 0) >= 0 && (+i | 0) < DOC_HL.length ? +i | 0 : 0];
  const szOf = s => { const z = s && s.z != null ? +s.z | 0 : 1; return z >= 0 && z <= 2 ? z : 1; };
  const szKind = s => s.c === 'mark' ? 'mark' : s.c === 'text' ? 'text' : 'pen';
  const docW = (s, W, d) => { const k = szKind(s), z = szOf(s); return Math.max(DOC_SZMIN[k][z], W * (d && d.board ? DOC_SZ_BOARD : DOC_SZ)[k][z]); };
  const inkFor = (d, i) => d && d.board ? DOC_CHALK[(+i | 0) >= 0 && (+i | 0) < DOC_CHALK.length ? +i | 0 : 0] : inkOf(i);
  let docHl = 0; const docSz = { pen: 1, mark: 1, text: 1 };
  const docTargets = () => members().filter(L => live(L) && L.proto >= DOC_PROTO);
  const fullKey = sk => sk.startsWith('me/') ? meId() + '/' + sk.slice(3) : sk;          // how others know a mark
  const localKey = fk => fk.startsWith(meId() + '/') ? 'me/' + fk.slice(meId().length + 1) : fk;
  const docPick = document.createElement('input'); docPick.type = 'file'; docPick.id = 'docpick'; docPick.multiple = true;
  docPick.accept = 'application/pdf,.pdf,image/*'; docPick.hidden = true; document.body.append(docPick);
  docPick.addEventListener('change', () => { const f = [...(docPick.files || [])]; docPick.value = ''; if (f.length) docStart(f); });
  function docAsk() {
    if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return; }
    if (!docTargets().length) { noteUpdate(T('The other person needs to update Telegrf for this.')); return; }
    $('#docchoose').hidden = false;
  }
  $('#docfile').addEventListener('click', () => { $('#docchoose').hidden = true; docPick.click(); });
  $('#docblank').addEventListener('click', () => { $('#docchoose').hidden = true; docBlank(); });
  $('#docboard').addEventListener('click', () => { $('#docchoose').hidden = true; docBoard(); });

  // ---- turning a file into pages (on this device) ----
  async function loadPdfjs() {
    if (pdfjs) return pdfjs;
    const m = await import(new URL(PDFJS.lib, location.href).href);
    m.GlobalWorkerOptions.workerSrc = new URL(PDFJS.worker, location.href).href;
    return (pdfjs = m);
  }
  const pageCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return [c, g]; };
  async function pdfSource(file) {
    const lib = await loadPdfjs();
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    return { total: pdf.numPages, n: Math.min(pdf.numPages, DOC_MAX_PAGES), done: () => pdf.destroy(),
      fields: () => pdfFields(pdf, Math.min(pdf.numPages, DOC_MAX_PAGES)),
      render: async i => {
        const pg = await pdf.getPage(i + 1), v1 = pg.getViewport({ scale: 1 }), v = pg.getViewport({ scale: Math.min(3, 1800 / Math.max(v1.width, v1.height)) });
        const [c, g] = pageCanvas(v.width, v.height); await pg.render({ canvasContext: g, viewport: v, annotationMode: lib.AnnotationMode.ENABLE_STORAGE }).promise; pg.cleanup(); return c;
      } };
  }
  // The boxes a PDF form has for typing, ticking and picking, with where they sit on each page (0..1 of the page).
  async function pdfFields(pdf, n) {
    const out = [], r4 = v => Math.round(v * 10000) / 10000;
    for (let i = 0; i < n && out.length < 600; i++) {
      const pg = await pdf.getPage(i + 1), vp = pg.getViewport({ scale: 1 });
      for (const a of await pg.getAnnotations({ intent: 'display' })) {
        if (a.subtype !== 'Widget' || !a.fieldName || a.hidden || out.length >= 600) continue;
        const t = a.fieldType === 'Tx' ? 'tx' : a.fieldType === 'Ch' ? 'ch' : a.fieldType === 'Btn' && a.checkBox ? 'cb' : a.fieldType === 'Btn' && a.radioButton ? 'rd' : '';
        if (!t) continue;
        const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect);
        const f = { i: String(a.id).slice(0, 20), p: i, t, n: String(a.fieldName).slice(0, 120), lb: String(a.alternativeText || '').slice(0, 120),
          r: [r4(Math.min(x1, x2) / vp.width), r4(Math.min(y1, y2) / vp.height), r4(Math.abs(x2 - x1) / vp.width), r4(Math.abs(y2 - y1) / vp.height)] };
        if (a.readOnly) f.ro = 1;
        if (t === 'tx') { f.v = typeof a.fieldValue === 'string' ? a.fieldValue.slice(0, 2000) : ''; if (a.multiLine) f.ml = 1; if (a.maxLen > 0) f.mx = a.maxLen; if (a.comb) f.cm = 1; }
        else if (t === 'cb') { f.ev = String(a.exportValue || 'Yes'); f.v = a.fieldValue != null && a.fieldValue !== 'Off' && String(a.fieldValue) === f.ev; }
        else if (t === 'rd') { f.ev = String(a.buttonValue || ''); f.v = a.fieldValue != null && String(a.fieldValue) === f.ev; }
        else { f.o = (a.options || []).slice(0, 200).map(o => [String(o.exportValue).slice(0, 120), String(o.displayValue).slice(0, 120)]); f.v = String(Array.isArray(a.fieldValue) ? a.fieldValue[0] || '' : a.fieldValue || ''); }
        out.push(f);
        // the pictures of the pages show the boxes empty; the answers are drawn live on top
        try { pdf.annotationStorage.setValue(a.id, { value: t === 'cb' || t === 'rd' ? false : t === 'ch' ? [] : '' }); } catch (_) {}
      }
      pg.cleanup();
    }
    return out;
  }
  function imgSource(files) {
    return { total: files.length, n: Math.min(files.length, DOC_MAX_PAGES), done: () => {},
      render: async i => {
        const bmp = await createImageBitmap(files[i]), sc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
        const [c, g] = pageCanvas(bmp.width * sc, bmp.height * sc); g.drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close(); return c;
      } };
  }
  const toJpeg = c => { const s = c.toDataURL('image/jpeg', 0.8); c.width = c.height = 0; return s; };

  async function docStart(files) {
    const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    const pdfs = files.filter(isPdf), imgs = files.filter(f => !isPdf(f) && (/^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i.test(f.name)));
    if (!pdfs.length && !imgs.length) { note(T('Pick a PDF or a picture.'), 'warn'); return; }
    for (const f of pdfs.slice(0, 4)) await docFrom([f], true);
    if (imgs.length) await docFrom(imgs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), false);
  }
  function docOpenMine(d) {
    docs.set(d.key, d); docMin = false; docLay = docLay.length > 1 ? [d.key, docLay[0]] : [d.key];
    const m = { t: 'dopen', id: d.id, name: d.name, n: d.n, ar: d.ar[0], p: 0 }; if (d.blank) m.blank = 1; if (d.board) m.board = 1;
    sendAll(m, d.board ? BOARD_PROTO : DOC_PROTO); sendAll({ t: 'dlay', v: docLay }, DOC_PROTO);
    for (const L of docTargets()) docSendFields(L, d);
    sysLine(T('You are showing "{0}". Only the people in this call can see it.', d.name), true);
    docLog(d, 'me', 'open'); renderDocs();
  }
  async function docFrom(files, pdf, title, share) {
    if (!inSession) return;
    note(T('Getting it ready…'));
    let src, first;
    let fields = [];
    try { src = pdf ? await pdfSource(files[0]) : imgSource(files); if (pdf) { try { fields = await src.fields(); } catch (_) {} } first = await src.render(0); }
    catch (e) {
      if (src) { try { src.done(); } catch (_) {} }
      note(!pdf ? T("Couldn't open that photo. Try another one.") : e && e.name === 'PasswordException' ? T('This PDF is locked with a password. Save a copy without the password and try again.') : T("Couldn't open that PDF."), 'warn');
      return;
    }
    note(src.total > DOC_MAX_PAGES ? T('Showing the first {0} pages.', DOC_MAX_PAGES) : '');
    const id = uid(), ar = first.width / first.height;
    const d = { key: meId() + '/' + id, id, mine: true, owner: null, name: title || clean(files[0].name.replace(/\.[^.]+$/, ''), 80) || T('Document'),
      n: src.n, pages: new Array(src.n).fill(null), ar: new Array(src.n).fill(ar), page: 0, marks: new Map(), zoom: 1, files, src, want: null,
      fields: new Map(fields.map(f => [f.i, f])), pdf: !!pdf, allowSave: !!share };
    d.pages[0] = toJpeg(first);
    docOpenMine(d); docPump(d);
  }
  // A blank page to write and draw on together. Nothing to send but the marks.
  function docBlank() {
    if (!inSession || !docTargets().length) return;
    const id = uid(); docBlanks++;
    docOpenMine({ key: meId() + '/' + id, id, mine: true, owner: null, blank: true, name: docBlanks > 1 ? T('Blank page {0}', docBlanks) : T('Blank page'),
      n: 1, pages: [], ar: [0.773], page: 0, marks: new Map(), zoom: 1, files: [], fields: new Map() });
    if (docTool !== 'pen' && docTool !== 'text') { docTool = 'pen'; renderDocs(); }
  }
  // v96: a chalkboard to teach on: wide, dark green, big chalk writing that a whole class can read.
  let docBoards = 0;
  function docBoard() {
    if (!inSession || !docTargets().length) return;
    if (members().some(L => !(L.proto >= BOARD_PROTO))) noteUpdate(T('Some people need the latest Telegrf to see the chalkboard.'));
    const id = uid(); docBoards++;
    const d = { key: meId() + '/' + id, id, mine: true, owner: null, blank: true, board: true, name: docBoards > 1 ? T('Chalkboard {0}', docBoards) : T('Chalkboard'),
      n: 1, pages: [], ar: [16 / 9], page: 0, marks: new Map(), zoom: 1, files: [], fields: new Map() };
    docOpenMine(d);
    // on a computer, start typing at the top left right away; on a phone or tablet, draw with a finger
    const keys = matchMedia('(pointer: fine)').matches;
    docTool = keys ? 'text' : 'pen'; renderDocs();
    if (keys) setTimeout(() => { const v = docViewEls.find(x => x.key === d.key); if (v && v.w) docTextAt(v, d, 40, 50); }, 80);
  }
  const BOARD_SUBS = [[/\*/g, '×'], [/\^2/g, '²'], [/\^3/g, '³'], [/<=/g, '≤'], [/>=/g, '≥'], [/!=/g, '≠'], [/\bsqrt\b/g, '√'], [/\bpi\b/g, 'π'], [/->/g, '→']];
  const boardMath = t => BOARD_SUBS.reduce((a, [r, w]) => a.replace(r, w), t);
  // Render the rest of the pages one at a time (the one being looked at first) and send each as it's ready.
  async function docPump(d) {
    await Promise.all(docTargets().map(L => docSendPage(L, d, 0)));
    for (;;) {
      if (docs.get(d.key) !== d) break;
      const p = d.want != null && !d.pages[d.want] ? d.want : d.pages.findIndex(x => !x); if (p < 0) break;
      try { const c = await d.src.render(p); d.ar[p] = c.width / c.height; d.pages[p] = toJpeg(c); }
      catch (_) { const [c] = pageCanvas(850, 1100); d.pages[p] = toJpeg(c); }
      docRefresh(d);
      await Promise.all(docTargets().map(L => docSendPage(L, d, p)));
    }
    try { d.src.done(); } catch (_) {} d.src = null;
  }
  const docNap = ms => new Promise(r => setTimeout(r, ms));
  async function docSend(L, m) {   // don't flood the link: wait while a lot is still waiting to go out
    const c = L.conn;
    for (let k = 0; k < 600 && live(L) && c.dataChannel && c.dataChannel.bufferedAmount > 512 * 1024; k++) await docNap(25);
    sendTo(L, m);
  }
  async function docSendPage(L, d, p) {
    const s = d.pages[p]; if (!s) return;
    const n = Math.ceil(s.length / DOC_PIECE);
    for (let i = 0; i < n; i++) {
      if (docs.get(d.key) !== d || !live(L)) return;
      const m = { t: 'dpg', id: d.id, p, i, n, d: s.slice(i * DOC_PIECE, (i + 1) * DOC_PIECE) }; if (!i) m.ar = d.ar[p];
      await docSend(L, m);
    }
  }
  // ---- the activity record: who opened, filled in, signed and saved what, and when (kept with the document, in memory)
  const meName = () => (myName || '').trim() || T('This device');
  const fieldLabel = f => f.lb || String(f.n).split('.').pop().replace(/\[\d+\]/g, '').replace(/[_-]+/g, ' ').trim() || f.n;
  function docLog(d, who, k, a) {
    if (!d.log) d.log = [];
    const name = who === 'me' || !who ? meName() : nameOf(who), last = d.log[d.log.length - 1];
    if (last && last.name === name && last.k === k && (k === 'field' || k === 'mark') && last.a === a) { last.at = Date.now(); return; }
    if (d.log.length < 3000) d.log.push({ at: Date.now(), name, k, a });
  }
  const LOGTXT = { open: '{0} opened the document', field: '{0} filled in "{1}"', sign: '{0} signed page {1}', note: '{0} added a note on page {1}',
    mark: '{0} marked page {1}', page: '{0} added page {1}', permon: '{0} let others save', permoff: '{0} turned off saving for others', save: '{0} saved this PDF', send: '{0} sent this PDF to everyone in the call' };
  function docSendFields(L, d) {
    const f = [...d.fields.values()]; for (let i = 0; i < f.length; i += 120) sendTo(L, { t: 'dfld', id: d.id, f: f.slice(i, i + 120) });
    if (d.allowSave) sendTo(L, { t: 'dperm', id: d.id, save: 1 });
  }
  const markMsg = (d, sk, s, end) => {
    const m = { t: 'dmk', k: d.key, p: s.p, s: sk.slice(sk.indexOf('/') + 1), w: fullKey(sk).split('/')[0], c: s.c === 'mark' ? 'm' : s.c === 'text' ? 't' : 'p', pts: s.pts, o: s.col || 0, z: szOf(s), e: end ? 1 : 0 };
    if (s.c === 'text') { m.tx = s.tx; m.tv = s.v | 0; }
    if (s.c === 'sign') { m.c = 'g'; m.im = s.im; m.sw = s.sw; m.ar = s.ar; }
    return m;
  };
  // Someone joins the call while documents are showing: send them what's on screen.
  async function docJoin(L) {
    if (!(L.proto >= DOC_PROTO)) return;
    const mine = [...docs.values()].filter(d => d.mine); if (!mine.length) return;
    for (const d of mine) { if (d.board && !(L.proto >= BOARD_PROTO)) continue; const m = { t: 'dopen', id: d.id, name: d.name, n: d.n, ar: d.ar[0], p: d.page }; if (d.blank) m.blank = 1; if (d.board) m.board = 1; sendTo(L, m); docSendFields(L, d); }
    sendTo(L, { t: 'dlay', v: docLay });
    for (const d of mine) {
      for (const [sk, s] of d.marks) if (s.pts.length) sendTo(L, markMsg(d, sk, s, true));
      if (!d.blank) for (const p of [d.page, ...d.pages.keys()].filter((p, i, a) => a.indexOf(p) === i)) await docSendPage(L, d, p);
    }
  }
  function docClose(key) {
    const d = docs.get(key); if (!d) return;
    docs.delete(key);
    if (d.mine) { sendAll({ t: 'dclose', id: d.id }, DOC_PROTO); sysLine(T('You stopped showing "{0}".', d.name), true); }
    renderDocs();
    if (d.mine && docLay.length) sendAll({ t: 'dlay', v: docLay }, DOC_PROTO);
  }
  // v102: Close in the documents header: stop showing mine, put away the ones others show me
  function docCloseAll(onlyBoards, then) {
    docTextEnd(true);
    const list = [...docs.values()].filter(d => !onlyBoards || (d.mine && d.board));
    if (!list.length) { if (then) then(); return; }
    const mine = list.filter(d => d.mine), work = mine.filter(d => d.marks.size || d.fields.size);
    const go = () => {
      for (const d of list) {
        if (d.mine) docClose(d.key);
        else { docs.delete(d.key); sysLine(T('You closed "{0}". {1} can show it again if you need it.', d.name, nameOf(d.owner)), true); }
      }
      docMin = false; renderDocs(); if (then) then();
    };
    if (!mine.length) { go(); return; }
    const names = mine.map(d => '"' + d.name + '"').join(', ');
    const acts = [{ label: T('Cancel'), quiet: true }];
    if (work.length) acts.push({ label: T('Save first'), quiet: true, fn: () => { docMin = false; renderDocs(); docShow(work[0].key); docSaveAsk(work[0], false); } });
    acts.push({ label: onlyBoards ? T('End class mode') : T('Close'), danger: true, fn: go });
    askCard(onlyBoards ? T('End class mode?') : T('Close for everyone?'), (onlyBoards ? T('The chalkboard closes for everyone too.') : T('Everyone in the call stops seeing {0}.', names)) + (work.length ? ' ' + T('Nothing on it is kept unless you save it first.') : ''), acts);
  }
  // a small question on top of everything, with buttons
  function askCard(title, text, acts) {
    const wrap = el('div', 'sheetwrap askcard'), sh = el('div', 'sheet'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
    sh.append(el('h2', '', title), el('p', 'hint', text));
    const row = el('div', 'askbtns');
    for (const a of acts) { const b = el('button', (a.quiet ? 'quiet' : '') + (a.danger ? ' danger' : ''), a.label); b.type = 'button'; b.addEventListener('click', () => { wrap.remove(); if (a.fn) a.fn(); }); row.append(b); }
    sh.append(row); wrap.append(sh); wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
    document.body.append(wrap); setTimeout(() => { const b = row.querySelector('.danger'); if (b) b.focus(); }, 30);
  }
  function docGo(d, p) {
    p = Math.max(0, Math.min(d.n - 1, p)); if (p === d.page) return;
    docTextEnd(true); d.page = p; if (d.mine) d.want = p;
    sendAll({ t: 'dpage', k: d.key, id: d.mine ? d.id : undefined, p }, DOC_PROTO); docRefresh(d);
  }
  function docAddPage(d) {
    if (!d.blank || d.n >= DOC_MAX_PAGES) return;
    d.n++; d.ar.push(d.ar[0]); sendAll({ t: 'dadd', k: d.key, n: d.n }, DOC_PROTO); docLog(d, 'me', 'page', d.n); docGo(d, d.n - 1);
  }
  function docSetLay(v) { docTextEnd(true); docLay = v.filter((k, i) => docs.has(k) && v.indexOf(k) === i).slice(0, 2); renderDocs(); sendAll({ t: 'dlay', v: docLay }, DOC_PROTO); }
  function docShow(key) { if (docLay.includes(key)) return; docSetLay(docLay.length > 1 ? [key, docLay[0]] : [key]); }

  // ---- what came in from the others ----
  const docKeyOf = m => { const k = String(m.k || '').slice(0, 80); return docs.has(k) ? k : null; };
  const docOf = (L, m) => docs.get(L.id + '/' + String(m.id || '').slice(0, 20));
  function gotDopen(L, m) {
    const id = String(m.id || '').slice(0, 20), n = +m.n | 0; if (!id || !(n >= 1 && n <= DOC_MAX_PAGES)) return;
    const key = L.id + '/' + id; if (docs.has(key)) return;
    const ar = +m.ar > 0.2 && +m.ar < 5 ? +m.ar : 0.773, name = clean(m.name, 80) || T('Document');
    docs.set(key, { key, id, mine: false, owner: L, blank: !!m.blank || !!m.board, board: !!m.board, name, n, pages: new Array(n).fill(null), ar: new Array(n).fill(ar), page: Math.max(0, Math.min(n - 1, +m.p | 0)), marks: new Map(), parts: new Map(), zoom: 1, fields: new Map() });
    docMin = false; docLay = docLay.length > 1 ? [key, docLay[0]] : [key];
    sysLine(T('{0} is showing you "{1}".', nameOf(L), name), true); docLog(docs.get(key), L, 'open');
    renderDocs(); messageAlert();
  }
  function gotDpg(L, m) {
    const d = docOf(L, m); if (!d || d.mine || d.blank) return;
    const p = +m.p | 0, n = +m.n | 0, i = +m.i | 0;
    if (p < 0 || p >= d.n || d.pages[p] || !(n > 0 && n <= 400 && i >= 0 && i < n) || typeof m.d !== 'string') return;
    let r = d.parts.get(p); if (!r || r.n !== n) { r = { n, got: 0, parts: new Array(n) }; d.parts.set(p, r); }
    if (!i && +m.ar > 0.2 && +m.ar < 5) d.ar[p] = +m.ar;
    if (!r.parts[i]) { r.parts[i] = m.d; r.got++; }
    if (r.got < n) return;
    d.parts.delete(p); const s = r.parts.join('');
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s)) return;
    d.pages[p] = s; docRefresh(d); if (!p) renderTabs();
  }
  function gotDpage(L, m) {
    const k = docKeyOf(m), d = k ? docs.get(k) : docOf(L, m); if (!d) return;
    const p = Math.max(0, Math.min(d.n - 1, +m.p | 0)); if (p === d.page) return;
    docTextEnd(true); d.page = p; if (d.mine) d.want = p; docRefresh(d);
  }
  function gotDadd(L, m) {
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k), n = Math.min(DOC_MAX_PAGES, +m.n | 0); if (!d.blank || n <= d.n) return;
    while (d.ar.length < n) d.ar.push(d.ar[0]); d.n = n; docLog(d, L, 'page', n); docRefresh(d);
  }
  function gotDclose(L, m) { const d = docOf(L, m); if (!d || d.mine) return; docs.delete(d.key); sysLine(T('{0} stopped showing "{1}".', nameOf(L), d.name), true); renderDocs(); }
  function gotDlay(L, m) { if (!Array.isArray(m.v)) return; const v = m.v.slice(0, 2).map(x => String(x).slice(0, 80)).filter((k, i, a) => docs.has(k) && a.indexOf(k) === i); if (v.length) { docTextEnd(true); docLay = v; renderDocs(); } }
  function gotDpt(L, m) { const k = docKeyOf(m); if (!k) return; docPtrs.set(L.id, { k, p: +m.p | 0, x: c1000(m.x), y: c1000(m.y), at: performance.now(), color: docColor(L.id), name: nameOf(L) }); docKick(); }
  // v119: words someone is still typing (shown with a cursor until they press Enter)
  function gotDtyp(L, m) {
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k);
    const who = typeof m.w === 'string' && m.w.length < 60 && !m.w.includes('/') ? m.w : L.id, sk = localKey(who + '/' + String(m.s).slice(0, 20));
    const s = d.marks.get(sk), tx = clean(m.tx, 200);
    if (s && !s.live) return;   // already finished
    if (!tx) { if (s) { d.marks.delete(sk); docKick(); } return; }
    if (s) { s.tx = tx; docKick(); return; }
    if (d.marks.size >= 1500 || !Array.isArray(m.pts) || m.pts.length < 2) return;
    d.marks.set(sk, { p: Math.max(0, Math.min(d.n - 1, +m.p | 0)), c: 'text', pts: [c1000(m.pts[0]), c1000(m.pts[1])], tx, col: Math.max(0, Math.min(DOC_INKS.length - 1, +m.o | 0)), z: szOf(m), live: L.id });
    docKick();
  }
  function gotDmk(L, m) {
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k);
    const who = typeof m.w === 'string' && m.w.length < 60 && !m.w.includes('/') ? m.w : L.id, sk = localKey(who + '/' + String(m.s).slice(0, 20));
    let s = d.marks.get(sk);
    if (s && s.live && m.c === 't') { const tx = clean(m.tx, 200); delete s.live; if (tx) s.tx = tx; else { d.marks.delete(sk); docKick(); return; } }
    if (!s) {
      if (d.marks.size >= 1500) return;
      const c = m.c === 'm' ? 'mark' : m.c === 't' ? 'text' : m.c === 'g' ? 'sign' : 'pen';
      s = { p: Math.max(0, Math.min(d.n - 1, +m.p | 0)), c, pts: [], col: Math.max(0, Math.min((c === 'mark' ? DOC_HL : DOC_INKS).length - 1, +m.o | 0)), z: szOf(m) };
      if (c === 'text') { s.tx = clean(m.tx, 300); if (!s.tx) return; s.v = Math.max(0, +m.tv | 0); }
      if (c === 'sign') {
        if (typeof m.im !== 'string' || m.im.length > 120000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.im)) return;
        s.im = m.im; s.sw = Math.max(20, Math.min(1000, +m.sw || 280)); s.ar = Math.max(0.5, Math.min(12, +m.ar || 3));
      }
      d.marks.set(sk, s); docLog(d, who === L.id ? L : (members().find(x => x.id === who) || L), c === 'sign' ? 'sign' : c === 'text' ? 'note' : 'mark', s.p + 1);
    }
    if (Array.isArray(m.pts) && s.pts.length < 8000) for (const v of m.pts.slice(0, (s.c === 'text' || s.c === 'sign' ? 2 : 8000) - s.pts.length)) s.pts.push(c1000(v));
    if (s.pts.length % 2) s.pts.pop();
    docKick();
  }
  function gotDfld(L, m) {
    const d = docOf(L, m); if (!d || d.mine || !Array.isArray(m.f)) return;
    const num = v => Math.max(0, Math.min(1, +v || 0));
    for (const f of m.f.slice(0, 120)) {
      if (d.fields.size >= 600 || !f || !['tx', 'cb', 'rd', 'ch'].includes(f.t) || !Array.isArray(f.r)) continue;
      const g = { i: String(f.i).slice(0, 20), p: Math.max(0, Math.min(d.n - 1, +f.p | 0)), t: f.t, n: clean(f.n, 120), lb: clean(f.lb, 120), r: f.r.slice(0, 4).map(num) };
      if (f.ro) g.ro = 1; if (f.ml) g.ml = 1; if (+f.mx > 0) g.mx = Math.min(2000, +f.mx | 0); if (f.cm) g.cm = 1;
      if (f.t === 'tx') g.v = typeof f.v === 'string' ? f.v.slice(0, 2000) : '';
      else if (f.t === 'ch') { g.o = Array.isArray(f.o) ? f.o.slice(0, 200).map(o => [String(o[0]).slice(0, 120), String(o[1]).slice(0, 120)]) : []; g.v = String(f.v || '').slice(0, 120); }
      else { g.ev = String(f.ev || '').slice(0, 120); g.v = !!f.v; }
      d.fields.set(g.i, g);
    }
    for (const v of docViewEls) if (v.key === d.key) { v.fkey = ''; docUpdateView(v); }
  }
  function docFieldSet(d, f, v, from) {   // a box changed here or on someone else's screen
    const nv = f.t === 'cb' || f.t === 'rd' ? !!v : String(v).slice(0, f.mx || 2000); if (nv === f.v) return; f.v = nv;
    if (f.t === 'rd' && f.v) for (const g of d.fields.values()) if (g !== f && g.t === 'rd' && g.n === f.n && g.v) { g.v = false; docFieldShow(d, g); }
    docFieldShow(d, f);
    docLog(d, from || 'me', 'field', fieldLabel(f));
    if (!from) sendAll({ t: 'dfv', k: d.key, f: f.i, v: f.v }, DOC_PROTO);
  }
  function docFieldShow(d, f) {
    for (const v of docViewEls) {
      if (v.key !== d.key || !v.fels) continue; const e = v.fels.get(f.i); if (!e || e === document.activeElement) continue;
      if (f.t === 'cb' || f.t === 'rd') e.checked = !!f.v; else e.value = f.v;
    }
  }
  function gotDfv(L, m) { const k = docKeyOf(m); if (!k) return; const d = docs.get(k), f = d.fields.get(String(m.f).slice(0, 20)); if (f) docFieldSet(d, f, m.v, L); }
  function gotDperm(L, m) {
    const d = docOf(L, m); if (!d || d.mine || d.allowSave === !!m.save) return; d.allowSave = !!m.save; docLog(d, L, d.allowSave ? 'permon' : 'permoff');
    if (docViewEls.some(v => v.key === d.key)) { docTextEnd(true); for (const v of docViewEls) if (v.ro) v.ro.disconnect(); docViews.innerHTML = ''; docViewEls = []; renderDocs(); }
    sysLine(d.allowSave ? T('{0} lets you save "{1}".', nameOf(L), d.name) : T('{0} turned off saving "{1}".', nameOf(L), d.name), true);
  }
  function docShift(s, dx, dy) {   // move a whole mark, keeping it on the page; returns how far it really moved
    let x0 = 1000, y0 = 1000, x1 = 0, y1 = 0;
    for (let i = 0; i + 1 < s.pts.length; i += 2) { x0 = Math.min(x0, s.pts[i]); x1 = Math.max(x1, s.pts[i]); y0 = Math.min(y0, s.pts[i + 1]); y1 = Math.max(y1, s.pts[i + 1]); }
    dx = Math.round(Math.max(-x0, Math.min(1000 - x1, dx))); dy = Math.round(Math.max(-y0, Math.min(1000 - y1, dy)));
    for (let i = 0; i + 1 < s.pts.length; i += 2) { s.pts[i] += dx; s.pts[i + 1] += dy; }
    return [dx, dy];
  }
  function gotDmv(L, m) {
    const k = docKeyOf(m); if (!k) return; const s = docs.get(k).marks.get(localKey(String(m.m).slice(0, 80)));
    if (s) { docShift(s, Math.max(-1000, Math.min(1000, +m.dx || 0)), Math.max(-1000, Math.min(1000, +m.dy || 0))); docKick(); }
  }
  function gotDsaveAsk(L, m) {
    const d = docs.get(meId() + '/' + String(m.id || '').slice(0, 20)); if (!d || !d.mine || d.allowSave) return;
    sysLine(T('{0} asked to save "{1}".', nameOf(L), d.name), true);
    note(T('{0} asked to save "{1}". To allow it, tap "Only you can save" above the document.', nameOf(L), d.name), null, 15000);
    for (const v of docViewEls) if (v.key === d.key) { const b = [...v.root.querySelectorAll('.docvbtn')].find(x => x.textContent === T('Only you can save')); if (b) { b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 6000); } }
  }
  function gotDmdel(L, m) {
    const k = docKeyOf(m); if (!k || !Array.isArray(m.m)) return; const d = docs.get(k);
    for (const fk of m.m.slice(0, 1500)) { const sk = localKey(String(fk).slice(0, 80)); d.marks.delete(sk); coForget(d, sk); }
    docKick();
  }
  function gotDclr(L, m) { const k = docKeyOf(m); if (!k) return; const d = docs.get(k), p = +m.p | 0; for (const [sk, s] of d.marks) if (s.p === p) d.marks.delete(sk); docKick(); }
  function docLeft(L) { let any = false; for (const [k, d] of docs) { if (d.owner === L) { docs.delete(k); any = true; } else for (const [sk, s] of d.marks) if (s.live === L.id) { d.marks.delete(sk); docKick(); } } docPtrs.delete(L.id); if (any) renderDocs(); }
  function docsReset() { docTextEnd(false); $('#signsheet').hidden = true; $('#savesheet').hidden = true; docs.clear(); docPtrs.clear(); docUndo.length = 0; docRedo.length = 0; docLay = []; docMin = false; docBlanks = 0; docBoards = 0; renderDocs(); }

  // ---- undo and erase ----
  function docRemove(d, keys) {   // take marks away here and everywhere; returns them so they can come back
    const back = []; for (const sk of keys) { const s = d.marks.get(sk); if (s) { back.push([sk, s]); d.marks.delete(sk); coForget(d, sk); } }
    if (back.length) sendAll({ t: 'dmdel', k: d.key, m: back.map(([sk]) => fullKey(sk)) }, DOC_PROTO);
    docKick(); return back;
  }
  // Undo and Redo: each step, when done, gives back the step that reverses it
  function docApply(a) {
    const d = docs.get(a.k); if (!d) return null;
    let inv = null;
    if (a.mv) {
      const [sk, to] = a.mv, s = d.marks.get(sk); if (!s) return null;
      const was = s.pts.slice(), dx = to[0] - s.pts[0], dy = to[1] - s.pts[1]; for (let i = 0; i < s.pts.length && i < to.length; i++) s.pts[i] = to[i];
      sendAll({ t: 'dmv', k: d.key, m: fullKey(sk), dx, dy }, DOC_PROTO); docKick(); inv = { k: a.k, p: a.p, mv: [sk, was] };
    }
    else if (a.txt) {   // v121: a line that was changed: put the other words back
      const [sk, to] = a.txt, s = d.marks.get(sk); if (!s || s.tx === to) return null;
      const was = s.tx; coLocal(d, sk, [{ d: 0, n: was.length }, { i: 0, s: to }]); docKick(); inv = { k: a.k, p: a.p, txt: [sk, was, to] };
    }
    else {   // v120: a step can take marks away and put others back at once (editing a line of typing)
      const back = a.add ? docRemove(d, a.add) : [], add = [];
      if (a.back) for (const [sk, s] of a.back) if (!d.marks.has(sk)) { d.marks.set(sk, s); sendAll(markMsg(d, sk, s, true), DOC_PROTO); add.push(sk); }
      if (!back.length && !add.length) return null; docKick(); inv = { k: a.k, p: a.p };
      if (add.length) inv.add = add; if (back.length) inv.back = back;
    }
    if (d.page !== a.p && a.p != null) docGo(d, a.p);
    return inv;
  }
  function docDoUndo() {
    docTextEnd(true);
    while (docUndo.length) { const inv = docApply(docUndo.pop()); if (inv) { docRedo.push(inv); return; } }
    note(T('Nothing to undo.'));
  }
  function docDoRedo() {
    docTextEnd(true);
    while (docRedo.length) { const inv = docApply(docRedo.pop()); if (inv) { docUndo.push(inv); return; } }
    note(T('Nothing to redo.'));
  }
  function docHits(v, d, x, y) {    // marks under the eraser at x,y (page pixels)
    const W = v.w, H = v.h, r = Math.max(10, W * 0.018), out = [];
    for (const [sk, s] of d.marks) {
      if (s.p !== d.page) continue;
      if (s.c === 'sign') {
        const x0 = s.pts[0] / 1000 * W, y0 = s.pts[1] / 1000 * H, w = s.sw / 1000 * W, h = w / s.ar;
        if (x >= x0 - r && x <= x0 + w + r && y >= y0 - r && y <= y0 + h + r) out.push(sk); continue;
      }
      if (s.c === 'text') {
        const fs = docW(s, W, d); v.g.font = '600 ' + fs + 'px ' + docFont(d);
        const x0 = s.pts[0] / 1000 * W, y0 = s.pts[1] / 1000 * H, w = v.g.measureText(s.tx).width;
        if (x >= x0 - r && x <= x0 + w + r && y >= y0 - r && y <= y0 + fs * 1.2 + r) out.push(sk); continue;
      }
      const lw = docW(s, W, d), lim = r + lw / 2;
      for (let i = 0; i + 1 < s.pts.length; i += 2) {
        const ax = s.pts[i] / 1000 * W, ay = s.pts[i + 1] / 1000 * H, bx = i + 3 < s.pts.length ? s.pts[i + 2] / 1000 * W : ax, by = i + 3 < s.pts.length ? s.pts[i + 3] / 1000 * H : ay;
        const dx = bx - ax, dy = by - ay, t = dx || dy ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))) : 0;
        if (Math.hypot(ax + t * dx - x, ay + t * dy - y) <= lim) { out.push(sk); break; }
      }
    }
    return out;
  }

  // ---- typing on the page ----
  // v120: click on a line of typing with T (or double-click it with any tool) to change it, like a text box in a
  // drawing app. The line comes off the board while you edit it and goes back changed; Esc puts it back as it was.
  function docTextHit(v, d, x, y) {
    const px = x / 1000 * v.w, py = y / 1000 * v.h;
    for (const sk of docHits(v, d, px, py).reverse()) { const s = d.marks.get(sk); if (s && s.c === 'text' && !s.live) return sk; }
    return null;
  }
  function docTextEdit(v, d, sk, x) {
    docTextEnd(true);
    const s = d.marks.get(sk); if (!s) return;
    const fs = docW(s, v.w, d); v.g.font = '600 ' + fs + 'px ' + docFont(d);
    let at = s.tx.length; if (x != null) { const want = (x - s.pts[0]) / 1000 * v.w; for (let i = 0; i <= s.tx.length; i++) if (v.g.measureText(s.tx.slice(0, i)).width >= want) { at = i; break; } }
    docTextAt(v, d, s.pts[0], s.pts[1], { sk, s, at });
  }

  // ---- v121: several people typing in the same line at once ----
  // A line stays on the board while it's being typed or changed. Each change is a small edit (put these letters here,
  // take those out) sent to the person showing the board, who puts the edits in one order, adjusts any that crossed,
  // and passes them on to everyone. So two people can type into "10 + 10 = " together and both see the same line.
  const coSrv = new Map();   // (person showing the board) line -> { base, log }: the edits so far, in order
  const coCl = new Map();    // (everyone) line -> { ver, out, outId, buf }: my edits not yet passed on
  const coId = (d, sk) => d.key + '|' + fullKey(sk);
  function coApply(t, ops) {
    for (const o of ops) {
      if (o.s != null) { const i = Math.max(0, Math.min(t.length, o.i | 0)); t = t.slice(0, i) + o.s + t.slice(i); }
      else { const i = Math.max(0, Math.min(t.length, o.d | 0)); t = t.slice(0, i) + t.slice(i + Math.max(0, o.n | 0)); }
    }
    return t;
  }
  function coTp(a, b, aw) {   // edit a, changed to come after edit b
    if (a.s != null && b.s != null) return [(a.i < b.i || (a.i === b.i && aw)) ? a : { i: a.i + b.s.length, s: a.s }];
    if (a.s != null) return [a.i <= b.d ? a : a.i >= b.d + b.n ? { i: a.i - b.n, s: a.s } : { i: b.d, s: a.s }];
    if (b.s != null) {
      if (b.i <= a.d) return [{ d: a.d + b.s.length, n: a.n }];
      if (b.i >= a.d + a.n) return [a];
      return [{ d: a.d, n: b.i - a.d }, { d: a.d + b.s.length, n: a.d + a.n - b.i }].filter(x => x.n > 0);
    }
    const ae = a.d + a.n, be = b.d + b.n;
    if (ae <= b.d) return [a];
    if (a.d >= be) return [{ d: a.d - b.n, n: a.n }];
    const n = a.n - (Math.min(ae, be) - Math.max(a.d, b.d));
    return n > 0 ? [{ d: Math.min(a.d, b.d), n }] : [];
  }
  function coXl(A, B, aw) {   // lists of edits: [A after B, B after A]
    if (!A.length || !B.length) return [A, B];
    if (A.length === 1 && B.length === 1) return [coTp(A[0], B[0], aw), coTp(B[0], A[0], !aw)];
    if (A.length > 1) { const [a1, B1] = coXl([A[0]], B, aw), [aR, B2] = coXl(A.slice(1), B1, aw); return [a1.concat(aR), B2]; }
    const [A1, b1] = coXl(A, [B[0]], aw), [A2, bR] = coXl(A1, B.slice(1), aw); return [A2, b1.concat(bR)];
  }
  const coOk = ops => Array.isArray(ops) && ops.length <= 8 && ops.every(o => o && typeof o === 'object' && (typeof o.s === 'string' ? o.s.length <= 300 && Number.isInteger(o.i) : Number.isInteger(o.d) && Number.isInteger(o.n) && o.n >= 0));
  const coClean = ops => ops.map(o => o.s != null ? { i: o.i, s: o.s.replace(/[\u0000-\u001f\u007f]/g, '') } : { d: o.d, n: o.n });
  // what's on screen changed by my typing: work out the edit and send it
  function coLocal(d, sk, ops) {
    const s = d.marks.get(sk); if (!s || !ops.length) return;
    s.tx = coApply(s.tx, ops).slice(0, 300);
    if (d.mine) { coServe(d, sk, s.v | 0, ops, meId(), 0); return; }
    const id = coId(d, sk), cl = coCl.get(id) || { ver: s.v | 0, out: null, buf: null }; coCl.set(id, cl);
    if (cl.out) { cl.buf = (cl.buf || []).concat(ops); return; }
    cl.out = ops; cl.outId = uid(); sendTo(d.owner, { t: 'tco', k: d.key, l: fullKey(sk), b: cl.ver, op: ops, c: cl.outId });
  }
  // (person showing the board) put an edit in order and pass it on
  function coServe(d, sk, base, ops, by, c, L) {
    const s = d.marks.get(sk); if (!s || s.c !== 'text') return;
    const id = coId(d, sk); let sv = coSrv.get(id); if (!sv) { sv = { base: s.v | 0, log: [] }; coSrv.set(id, sv); }
    const ver = sv.base + sv.log.length;
    if (by !== meId()) {
      if (base < sv.base || base > ver) { if (L) sendTo(L, { t: 'tcz', k: d.key, l: fullKey(sk), tx: s.tx, v: ver }); return; }
      for (const o of sv.log.slice(base - sv.base)) ops = coXl(ops, o, false)[0];
      const before = s.tx; s.tx = coApply(s.tx, ops).slice(0, 300); coCaret(d, sk, before, ops);
    }
    sv.log.push(ops); if (sv.log.length > 400) { sv.log.shift(); sv.base++; }
    s.v = ver + 1; docKick();
    sendAll({ t: 'tcs', k: d.key, l: fullKey(sk), v: s.v, op: ops, by, c }, DOC_PROTO);
  }
  function gotTco(L, m) {
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k); if (!d.mine || !coOk(m.op)) return;
    coServe(d, localKey(String(m.l).slice(0, 80)), +m.b | 0, coClean(m.op), L.id, String(m.c || '').slice(0, 20), L);
  }
  // (everyone else) an edit in its final order
  function gotTcs(L, m) {
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k); if (d.mine || L !== d.owner || !coOk(m.op)) return;
    const sk = localKey(String(m.l).slice(0, 80)), s = d.marks.get(sk); if (!s || s.c !== 'text') return;
    const id = coId(d, sk), cl = coCl.get(id), v = +m.v | 0;
    if (cl && m.by === meId() && cl.out && m.c === cl.outId) {   // mine, now in order
      cl.ver = v; s.v = v; cl.out = cl.buf; cl.buf = null;
      if (cl.out) { cl.outId = uid(); sendTo(d.owner, { t: 'tco', k: d.key, l: fullKey(sk), b: cl.ver, op: cl.out, c: cl.outId }); } else coCl.delete(id);
      return;
    }
    let ops = coClean(m.op);
    if (cl) { const [o1, x1] = coXl(cl.out || [], ops, false), [b1, x2] = coXl(cl.buf || [], x1, false); cl.out = cl.out ? o1 : null; cl.buf = cl.buf ? b1 : null; ops = x2; cl.ver = v; }
    const before = s.tx; s.tx = coApply(s.tx, ops).slice(0, 300); s.v = v; coCaret(d, sk, before, ops); docKick();
  }
  function gotTcz(L, m) {   // start again from the line as it is now
    const k = docKeyOf(m); if (!k) return; const d = docs.get(k); if (d.mine || L !== d.owner) return;
    const sk = localKey(String(m.l).slice(0, 80)), s = d.marks.get(sk); if (!s || s.c !== 'text') return;
    coCl.delete(coId(d, sk)); s.tx = clean(m.tx, 300); s.v = +m.v | 0;
    const ed = docEditing; if (ed && ed.d === d && ed.sk === sk) { ed.inp.value = s.tx; ed.last = s.tx; }
    docKick();
  }
  // someone else's edit landed in the line I'm typing in: update my box and keep my cursor where it was
  function coCaret(d, sk, before, ops) {
    const ed = docEditing; if (!ed || ed.d !== d || ed.sk !== sk) return;
    const s = d.marks.get(sk); if (!s || ed.inp.value === s.tx) return;
    let a = ed.inp.selectionStart | 0, z = ed.inp.selectionEnd | 0;
    for (const o of ops) {
      if (o.s != null) { if (o.i < a || (o.i === a && a !== z)) a += o.s.length; if (o.i < z) z += o.s.length; }
      else { const f = p => p <= o.d ? p : p >= o.d + o.n ? p - o.n : o.d; a = f(a); z = f(z); }
    }
    ed.inp.value = s.tx; ed.last = s.tx; try { ed.inp.setSelectionRange(a, z); } catch (_) {}
  }
  function coForget(d, sk) { const id = coId(d, sk); coSrv.delete(id); coCl.delete(id); }

  function docTextAt(v, d, x, y, edit) {
    docTextEnd(true);
    const fs = docW({ c: 'text', z: edit ? edit.s.z : docSz.text }, v.w, d), inp = document.createElement('input');
    inp.className = 'doctxt'; inp.maxLength = 300; inp.enterKeyHint = 'done'; inp.placeholder = T('Type here'); inp.autocomplete = 'off';
    const col = edit ? edit.s.col : docInk;
    Object.assign(inp.style, { fontFamily: docFont(d), color: inkFor(d, col) });
    const ed = docEditing = { inp, d, x, y, v, p: edit ? edit.s.p : d.page, col, z: edit ? edit.s.z : docSz.text, sk: edit ? edit.sk : null, before: edit ? edit.s.tx : null, made: false, last: edit ? edit.s.tx : '' };
    docTextPlace(ed);
    if (edit) inp.value = edit.s.tx;
    v.sheet.append(inp); inp.focus();
    inp.focus();
    if (edit) { try { inp.setSelectionRange(edit.at, edit.at); } catch (_) {} }
    if (d.board) inp.classList.add('board');
    inp.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault(); docTextEnd(true);
        // on the chalkboard, Enter goes to the next line, like working a problem down the board
        const ny = y + fs * 1.4 / v.h * 1000; if (d.board && docs.has(d.key) && ny < 960) docTextAt(v, d, x, ny);
      } else if (e.key === 'Escape') docTextEnd(true);
    });
    if (d.board) inp.addEventListener('input', () => {   // quick math typing: * becomes ×, ^2 becomes ², <= becomes ≤ …
      const b = inp.value, a = boardMath(b); if (a === b) return;
      const at = inp.selectionStart - (b.length - a.length); inp.value = a; try { inp.setSelectionRange(at, at); } catch (_) {}
    });
    inp.addEventListener('input', () => docTyped(ed));
    inp.addEventListener('blur', () => { if (docEditing === ed) docTextEnd(true); });
  }
  // each change in the typing box goes onto the board right away, for everyone
  function docTyped(ed) {
    if (!docs.has(ed.d.key)) return;
    const d = ed.d, now = ed.inp.value.replace(/[\u0000-\u001f\u007f]/g, '');
    if (!ed.sk) {   // a new line: it goes on the board with the first letter
      if (!now.trim()) return;
      const id = uid(), sk = 'me/' + id, s = { p: ed.p, c: 'text', pts: [ed.x, ed.y], tx: now, col: ed.col, z: ed.z, v: 0 };
      d.marks.set(sk, s); ed.sk = sk; ed.made = true; ed.last = now;
      sendAll(markMsg(d, sk, s, true), DOC_PROTO); docLog(d, 'me', 'note', ed.p + 1); docKick(); return;
    }
    const s = d.marks.get(ed.sk); if (!s) { ed.sk = null; ed.made = false; return docTyped(ed); }   // someone erased it meanwhile
    const old = s.tx; if (now === old) return;
    let a = 0; while (a < old.length && a < now.length && old[a] === now[a]) a++;
    let z = 0; while (z < old.length - a && z < now.length - a && old[old.length - 1 - z] === now[now.length - 1 - z]) z++;
    const ops = []; if (old.length - a - z > 0) ops.push({ d: a, n: old.length - a - z }); if (now.length - a - z > 0) ops.push({ i: a, s: now.slice(a, now.length - z) });
    ed.last = now; coLocal(d, ed.sk, ops); docKick();
  }
  // v101: put the typing box where it belongs on the page, at the page's current size
  function docTextPlace(ed) {
    const v = ed.v, x = ed.x, y = ed.y, fs = docW({ c: 'text', z: ed.z }, v.w, ed.d);
    Object.assign(ed.inp.style, { left: x / 1000 * v.w + 'px', top: y / 1000 * v.h + 'px', fontSize: fs + 'px', width: Math.max(140, v.w * (1 - x / 1000) - 6) + 'px' });
  }
  // v101: typing on the chalkboard on a phone: the keyboard covers half the screen, so show just the board,
  // the colors, the math keys and Done until the keyboard goes away
  function boardTypeCheck() {
    const a = document.activeElement, VVp = window.visualViewport;
    const small = matchMedia('(pointer: coarse)').matches || (VVp ? VVp.height : innerHeight) < 700;
    const on = !!(a && a.classList && a.classList.contains('doctxt') && a.classList.contains('board')) && small;
    if (docBox.classList.contains('bt') === on) return;
    docBox.classList.toggle('bt', on);
  }
  docBox.addEventListener('focusin', () => setTimeout(boardTypeCheck, 0));
  docBox.addEventListener('focusout', () => setTimeout(boardTypeCheck, 150));
  function docTextEnd(keep) {
    const ed = docEditing; if (!ed) return; docEditing = null;
    ed.inp.remove();
    const d = ed.d; if (!docs.has(d.key) || !ed.sk) { docKick(); return; }
    const s = d.marks.get(ed.sk);
    if (!s) { docKick(); return; }
    if (!s.tx.trim()) {   // the line was emptied: take it off the board (Undo brings back what was there before)
      docRemove(d, [ed.sk]); coForget(d, ed.sk);
      if (!ed.made) docDid({ k: d.key, p: ed.p, back: [[ed.sk, Object.assign({}, s, { tx: ed.before })]] });
      return;
    }
    if (ed.made) docDid({ k: d.key, p: ed.p, add: [ed.sk] });
    else if (s.tx !== ed.before) docDid({ k: d.key, p: ed.p, txt: [ed.sk, ed.before, s.tx] });
    docKick();
  }

  // ---- on screen ----
  function renderTabs() {
    docTabs.innerHTML = '';
    for (const d of docs.values()) {
      const b = el('button', 'doctab' + (docLay.includes(d.key) ? ' on' : '')); b.type = 'button';
      const th = el('span', 'docthumb' + (d.board ? ' board' : '')); if (d.pages[0]) { const i = document.createElement('img'); i.src = d.pages[0]; i.alt = ''; th.append(i); }
      const tx = el('span', 'doctabt'); tx.append(el('b', '', d.name), el('small', '', (d.mine ? T('You') : nameOf(d.owner)) + ' · ' + (d.n > 1 ? T('{0} pages', d.n) : T('1 page'))));
      b.append(th, tx); b.addEventListener('click', () => docShow(d.key)); docTabs.append(b);
    }
  }
  function renderDocs() {
    docLay = docLay.filter(k => docs.has(k)); if (!docLay.length && docs.size) docLay = [[...docs.keys()].pop()];
    const on = docs.size > 0 && !docMin && inSession;
    if (on && window.TelegrfGames && TelegrfGames.visible()) TelegrfGames.minimize();
    docBox.hidden = !on; document.body.classList.toggle('docon', on); document.body.classList.toggle('docwide', on && docWide.matches);
    $('#docpill').hidden = !(docs.size && docMin && inSession);
    $('#docpilln').textContent = docs.size > 1 ? T('{0} documents', docs.size) : docs.size ? [...docs.values()][0].name : T('Document');
    const mine = [...docs.values()].some(d => d.mine); $('#mdoc').classList.toggle('on', mine); $('#vdoc').classList.toggle('on', mine);
    if (!on) { docTextEnd(true); docViews.innerHTML = ''; docViewEls = []; docFace(); return; }
    renderTabs();
    $('#docsplit').hidden = docs.size < 2; $('#docsplit').classList.toggle('on', docLay.length > 1);
    for (const [id, t] of [['#docpoint', 'point'], ['#docmark', 'mark'], ['#docpen', 'pen'], ['#doctext', 'text'], ['#docerase', 'erase'], ['#docsign', 'sign'], ['#docmove', 'move']]) $(id).classList.toggle('on', docTool === t);
    docOpts();
    const same = docViewEls.length === docLay.length && docViewEls.every((v, i) => v.key === docLay[i]);
    if (!same) {
      docTextEnd(true);
      for (const v of docViewEls) if (v.ro) v.ro.disconnect();
      docViews.innerHTML = ''; docViewEls = docLay.map(k => docMakeView(docs.get(k))); for (const v of docViewEls) docViews.append(v.root);
    }
    docViews.classList.toggle('two', docLay.length > 1);
    docViewEls.forEach(docUpdateView); docFace();
  }
  const docRefresh = d => { for (const v of docViewEls) if (v.key === d.key) docUpdateView(v); };
  function docMakeView(d) {
    const root = el('div', 'docview'), bar = el('div', 'docvbar'), title = el('div', 'docvt');
    title.append(el('b', '', d.name), el('small', '', d.mine ? T('You are showing this') : T('Shown by {0}', nameOf(d.owner))));
    bar.append(title);
    const vbtn = (txt, cls, fn, tip) => { const b = el('button', 'docvbtn' + (cls ? ' ' + cls : ''), txt); b.type = 'button'; if (tip) b.title = tip; b.addEventListener('click', fn); bar.append(b); return b; };
    if (d.mine || d.allowSave) vbtn(T('Save'), 'save', () => docSaveAsk(d, false), T('Save as a PDF with everything filled in, marked and signed'));
    if (d.mine) {
      const ps = vbtn(d.allowSave ? T('Others can save') : T('Only you can save'), d.allowSave ? 'on' : '', () => {
        d.allowSave = !d.allowSave; ps.textContent = d.allowSave ? T('Others can save') : T('Only you can save'); ps.classList.toggle('on', d.allowSave);
        sendAll({ t: 'dperm', id: d.id, save: d.allowSave ? 1 : 0 }, DOC_PROTO); docLog(d, 'me', d.allowSave ? 'permon' : 'permoff');
      }, T('Choose whether the others in the call can save this document'));
      if (flags.files) vbtn(T('Send a copy'), '', () => docSaveAsk(d, true), T('Send everyone in the call a PDF with everything filled in, marked and signed'));
      vbtn(T('Stop showing'), 'stop', () => docClose(d.key));
    } else {
      if (!d.allowSave) { const ask = vbtn(d.asked ? T('Asked') : T('Ask to save'), '', () => { if (d.asked) return; d.asked = true; sendTo(d.owner, { t: 'dsaveask', id: d.id }); ask.textContent = T('Asked'); ask.disabled = true; note(T('You asked {0} to let you save it.', nameOf(d.owner))); }, T('Ask the person showing it to let you save a copy')); ask.disabled = !!d.asked; }
    }
    if (d.board && document.fullscreenEnabled && docBox.requestFullscreen) {   // v96: the board on the whole screen
      const fs = vbtn(T('Full screen'), '', () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else docBox.requestFullscreen().catch(() => {}); }, T('Show the chalkboard on the whole screen'));
      fs.classList.add('docfs');
    }
    if (!d.mine && (docs.size > 1 || docLay.length > 1)) {
      const hide = el('button', 'docvbtn', T('Hide')); hide.type = 'button'; hide.addEventListener('click', () => { docLay = docLay.filter(k => k !== d.key); if (docLay.length) renderDocs(); else { docMin = true; renderDocs(); } }); bar.append(hide);
    }
    const scroll = el('div', 'docscroll'), sheet = el('div', 'docsheet'), img = document.createElement('img'), wait = el('div', 'docwait', T('Loading page…')), cv = document.createElement('canvas');
    img.alt = d.name; img.draggable = false; cv.className = 'docink';
    if (d.blank) { img.hidden = true; wait.hidden = true; }
    if (d.board) sheet.classList.add('board');
    const flay = el('div', 'docfields'); sheet.append(img, wait, cv, flay); scroll.append(sheet);
    sheet.addEventListener('contextmenu', e => e.preventDefault());
    const btn = (txt, label) => { const b = el('button', '', txt); b.type = 'button'; b.setAttribute('aria-label', label); return b; };
    const nav = el('div', 'docnav'), prev = btn('‹', T('Previous page')), lbl = el('span', 'docpg'), next = btn('›', T('Next page')), add = btn('+', T('Add a page'));
    add.className = 'docaddpg'; add.hidden = !d.blank; nav.append(prev, lbl, next, add);
    const zoom = el('div', 'doczoom'), zo = btn('−', T('Zoom out')), zi = btn('+', T('Zoom in')); zoom.append(zo, zi);
    root.append(bar, scroll, nav, zoom);
    const v = { key: d.key, root, scroll, sheet, img, wait, cv, g: cv.getContext('2d'), lbl, prev, next, nav, shown: -1, w: 0, h: 0, dpr: 1, flay, fels: new Map(), fkey: '' };
    prev.addEventListener('click', () => docGo(d, d.page - 1)); next.addEventListener('click', () => docGo(d, d.page + 1));
    add.addEventListener('click', () => docAddPage(d));
    const Z = [1, 1.5, 2, 3];
    zo.addEventListener('click', () => { d.zoom = Z[Math.max(0, Z.indexOf(d.zoom) - 1)] || 1; docRefresh(d); });
    zi.addEventListener('click', () => { d.zoom = Z[Math.min(Z.length - 1, Z.indexOf(d.zoom) + 1)] || 1; docRefresh(d); });
    // pointing, marking, typing and erasing
    const at = e => { const r = cv.getBoundingClientRect(); return [c1000((e.clientX - r.left) / r.width * 1000), c1000((e.clientY - r.top) / r.height * 1000)]; };
    const px = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * v.w, (e.clientY - r.top) / r.height * v.h]; };
    let st = null, down = false, lastPt = 0, lastMk = 0, erased = null, mv = null;
    const mvFlush = () => { if (mv && (mv.dx || mv.dy)) { sendAll({ t: 'dmv', k: d.key, m: fullKey(mv.sk), dx: mv.dx, dy: mv.dy }, DOC_PROTO); mv.dx = mv.dy = 0; } };
    const erase = e => { const [x, y] = px(e), hit = docHits(v, d, x, y); if (hit.length) erased.push(...docRemove(d, hit)); };
    cv.addEventListener('pointerdown', e => {
      if (docTool === 'none' || docTool === 'text' || docTool === 'sign' || !docs.has(d.key)) return;
      e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} down = true;
      if (docTool === 'point') { docPoint(d, at(e)); return; }
      if (docTool === 'erase') { erased = []; erase(e); return; }
      if (docTool === 'move') {   // pick up the mark under the pointer (the top one)
        const [x, y] = px(e), hit = docHits(v, d, x, y); if (!hit.length) { down = false; return; }
        const sk = hit[hit.length - 1], m = d.marks.get(sk); mv = { sk, m, last: at(e), orig: m.pts.slice(), dx: 0, dy: 0, t: 0 }; return;
      }
      st = { id: uid(), p: d.page, c: docTool, pts: at(e), sent: 0, col: docTool === 'mark' ? docHl : docInk, z: docSz[docTool === 'mark' ? 'mark' : 'pen'] }; d.marks.set('me/' + st.id, st); docKick();
    });
    cv.addEventListener('pointermove', e => {
      const now = performance.now();
      if (erased) { erase(e); return; }
      if (mv) {
        const c = at(e), dx = c[0] - mv.last[0], dy = c[1] - mv.last[1]; mv.last = c;
        const [mx, my] = docShift(mv.m, dx, dy); mv.dx += mx; mv.dy += my; docKick();
        if (now - mv.t > 60) { mv.t = now; mvFlush(); } return;
      }
      if (st) { if (st.pts.length < 8000) st.pts.push(...at(e)); docKick(); if (now - lastMk > 60) { lastMk = now; docFlushMark(d, st, false); } return; }
      if (docTool === 'point' && (down || e.pointerType === 'mouse') && now - lastPt > 40) { lastPt = now; docPoint(d, at(e)); }
    });
    const up = () => {
      down = false;
      if (erased) { if (erased.length) docDid({ k: d.key, p: d.page, back: erased }); erased = null; }
      if (mv) { mvFlush(); if (mv.m.pts[0] !== mv.orig[0] || mv.m.pts[1] !== mv.orig[1]) docDid({ k: d.key, p: d.page, mv: [mv.sk, mv.orig] }); mv = null; }
      if (st) { if (st.pts.length === 2) st.pts.push(st.pts[0] + 1, st.pts[1]); docFlushMark(d, st, true); docLog(d, 'me', 'mark', st.p + 1); docDid({ k: d.key, p: st.p, add: ['me/' + st.id] }); }
      st = null; docKick();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('dblclick', e => {   // v120: double-click a line of typing with the pointer or move tool to change it
      if (!docs.has(d.key) || !['point', 'move'].includes(docTool)) return; const [x, y] = at(e), hit = docTextHit(v, d, x, y); if (!hit) return;
      e.preventDefault(); docTool = 'text'; renderDocs(); setTimeout(() => { const nv = docViewEls.find(q => q.key === d.key) || v; if (d.marks.has(hit)) docTextEdit(nv, d, hit, x); }, 30);
    });
    cv.addEventListener('click', e => {
      if (!docs.has(d.key)) return;
      if (docTool === 'text') { const [x, y] = at(e), hit = docTextHit(v, d, x, y); if (hit) docTextEdit(v, d, hit, x); else docTextAt(v, d, x, Math.max(0, y - 12)); }
      else if (docTool === 'sign' && docSig) {   // the signature's middle-left goes where they tapped
        const [x, y] = at(e), sw = 260, ar = docSig.ar, h = sw / ar * (v.w / v.h);
        const id = uid(), sk = 'me/' + id, s = { p: d.page, c: 'sign', pts: [c1000(x - 10), c1000(y - h / 2)], im: docSig.im, sw, ar };
        d.marks.set(sk, s); docDid({ k: d.key, p: d.page, add: [sk] }); sendAll(markMsg(d, sk, s, true), DOC_PROTO); docLog(d, 'me', 'sign', d.page + 1);
        docTool = 'none'; renderDocs(); docKick();
      }
    });
    if (typeof ResizeObserver === 'function') { v.ro = new ResizeObserver(() => docUpdateView(v)); v.ro.observe(scroll); }
    return v;
  }
  function docUpdateView(v) {
    const d = docs.get(v.key); if (!d) return;
    const p = Math.max(0, Math.min(d.n - 1, d.page)), src = d.blank ? null : d.pages[p];
    v.lbl.textContent = T('Page {0} of {1}', p + 1, d.n); v.nav.hidden = d.n < 2 && !d.blank;
    v.prev.disabled = p <= 0; v.next.disabled = p >= d.n - 1;
    if (v.shown !== p) v.scroll.scrollTop = 0;
    if (!d.blank && (v.shown !== p || v.src !== src)) { v.src = src; if (src) v.img.src = src; else v.img.removeAttribute('src'); v.wait.hidden = !!src; }
    v.shown = p;
    const ar = d.ar[p] || 0.773, cw = Math.max(60, v.scroll.clientWidth - 24), ch = Math.max(60, v.scroll.clientHeight - 76);
    const w = Math.round(Math.min(cw, ch * ar) * (d.zoom || 1)), h = Math.round(w / ar), dpr = Math.min(2, devicePixelRatio || 1);
    v.sheet.style.width = w + 'px'; v.sheet.style.height = h + 'px';
    if (v.w !== w || v.h !== h || v.dpr !== dpr) { v.w = w; v.h = h; v.dpr = dpr; v.cv.width = Math.round(w * dpr); v.cv.height = Math.round(h * dpr); if (docEditing && docEditing.v === v) docTextPlace(docEditing); }
    v.cv.classList.toggle('off', docTool === 'none'); v.cv.dataset.tool = docTool;
    v.flay.classList.toggle('off', ['pen', 'mark', 'erase', 'sign', 'move'].includes(docTool));
    const fk = p + '|' + w + '|' + h + '|' + d.fields.size;
    if (v.fkey !== fk && !(v.flay.contains(document.activeElement) && v.fkey.split('|')[0] === String(p) && v.fkey.split('|')[3] === String(d.fields.size))) { v.fkey = fk; docFieldsDraw(v, d, p); }
    docKick();
  }
  // The form's own boxes, as real boxes everyone can type in.
  function docFieldsDraw(v, d, p) {
    v.flay.innerHTML = ''; v.fels.clear();
    for (const f of d.fields.values()) {
      if (f.p !== p) continue;
      const [x, y, w, h] = f.r, px = h * v.h; let e;
      if (f.t === 'tx') {
        e = document.createElement(f.ml ? 'textarea' : 'input'); if (!f.ml) e.type = 'text'; e.value = f.v || ''; if (f.mx) e.maxLength = f.mx;
        e.style.fontSize = Math.max(7, Math.min(f.ml ? v.w * 0.016 : px * 0.72, v.w * 0.022)) + 'px';
        if (f.cm && f.mx) { e.style.letterSpacing = Math.max(0, w * v.w / f.mx - Math.min(px * 0.72, v.w * 0.022) * 0.6) + 'px'; e.style.paddingLeft = '2px'; }
        e.addEventListener('input', () => docFieldSet(d, f, e.value));
        e.addEventListener('change', () => docFieldSet(d, f, e.value));
      } else if (f.t === 'ch') {
        e = document.createElement('select'); e.style.fontSize = Math.max(7, Math.min(px * 0.7, v.w * 0.02)) + 'px';
        e.append(new Option('', '')); for (const [ev, dv] of f.o || []) e.append(new Option(dv || ev, ev)); e.value = f.v || '';
        e.addEventListener('change', () => docFieldSet(d, f, e.value));
      } else {
        e = document.createElement('input'); e.type = 'checkbox'; e.checked = !!f.v; e.className = f.t === 'rd' ? 'rd' : '';
        e.addEventListener('change', () => docFieldSet(d, f, e.checked));
      }
      e.classList.add('docfld'); e.setAttribute('aria-label', f.n); if (f.lb) e.title = f.lb; e.disabled = !!f.ro; e.spellcheck = false; e.autocomplete = 'off';
      Object.assign(e.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' });
      e.addEventListener('keydown', ev => ev.stopPropagation());
      v.flay.append(e); v.fels.set(f.i, e);
    }
  }
  function docPoint(d, [x, y]) {
    docPtrs.set('me', { k: d.key, p: d.page, x, y, at: performance.now(), color: docColor(meId()), name: '' }); docKick();
    sendAll({ t: 'dpt', k: d.key, p: d.page, x, y }, DOC_PROTO);
  }
  function docFlushMark(d, s, end) {
    const pts = s.pts.slice(s.sent); if (!pts.length && !end) return; s.sent = s.pts.length;
    sendAll({ t: 'dmk', k: d.key, p: s.p, s: s.id, c: s.c === 'mark' ? 'm' : 'p', pts, o: s.col || 0, z: szOf(s), e: end ? 1 : 0 }, DOC_PROTO);
  }
  const docKick = () => { if (!docRaf) docRaf = requestAnimationFrame(docDraw); };
  function docDraw() {
    docRaf = 0; const now = performance.now(); let again = false;
    for (const v of docViewEls) {
      const d = docs.get(v.key); if (!d || !v.w) continue;
      const g = v.g, W = v.w, H = v.h, p = d.page;
      g.setTransform(v.dpr, 0, 0, v.dpr, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [sk, s] of d.marks) {
        if (s.p !== p || s.pts.length < 2) continue;
        if (s.c === 'sign') {
          if (!s.img) { s.img = new Image(); s.img.onload = docKick; s.img.src = s.im; }
          if (s.img.complete && s.img.naturalWidth) { g.globalCompositeOperation = 'source-over'; const w = s.sw / 1000 * W; g.drawImage(s.img, s.pts[0] / 1000 * W, s.pts[1] / 1000 * H, w, w / s.ar); }
          continue;
        }
        if (s.c === 'text') {
          g.globalCompositeOperation = 'source-over'; g.fillStyle = inkFor(d, s.col); g.textBaseline = 'top';
          g.font = '600 ' + docW(s, W, d) + 'px ' + docFont(d); if (docEditing && docEditing.d === d && docEditing.sk === sk) continue; g.fillText(s.live ? s.tx + '|' : s.tx, s.pts[0] / 1000 * W, s.pts[1] / 1000 * H); continue;
        }
        if (s.c === 'mark') { g.globalCompositeOperation = d.board ? 'source-over' : 'multiply'; g.strokeStyle = 'rgba(' + hlOf(s.col).join(',') + (d.board ? ',.35)' : ',.45)'); }
        else { g.globalCompositeOperation = 'source-over'; g.strokeStyle = inkFor(d, s.col); }
        g.lineWidth = docW(s, W, d);
        g.beginPath(); for (let i = 0; i + 1 < s.pts.length; i += 2) { const x = s.pts[i] / 1000 * W, y = s.pts[i + 1] / 1000 * H; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      for (const q of docPtrs.values()) {
        if (q.k !== v.key || q.p !== p) continue;
        const age = now - q.at; if (age > 2600) continue; again = true;
        const a = age < 1800 ? 1 : 1 - (age - 1800) / 800, x = q.x / 1000 * W, y = q.y / 1000 * H;
        g.fillStyle = q.color; g.globalAlpha = a * 0.3; g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
        g.globalAlpha = a; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
        if (q.name) {
          g.font = '600 12px system-ui, -apple-system, sans-serif'; g.textBaseline = 'alphabetic'; const tw = g.measureText(q.name).width;
          const lx = Math.min(x + 12, W - tw - 14), ly = Math.min(y + 12, H - 22);
          g.fillStyle = q.color; g.beginPath(); if (g.roundRect) g.roundRect(lx, ly, tw + 12, 20, 6); else g.rect(lx, ly, tw + 12, 20); g.fill();
          g.fillStyle = '#fff'; g.fillText(q.name, lx + 6, ly + 14);
        }
      }
      g.globalAlpha = 1;
    }
    if (again) docKick();
  }
  // On a phone the document fills the screen, so keep a small picture of the other person in the corner.
  function docFace() {
    const v = $('#docface'), on = !docBox.hidden && !docWide.matches;
    let s = null;
    if (on && vid) {
      const d = docs.get(docLay[0]), order = d && !d.mine ? [d.owner, ...members()] : members();
      for (const L of order) { const p = L && vpeer(L); if (p && p.remote && p.remote.getVideoTracks().some(t => t.readyState === 'live')) { s = p.remote; break; } }
    }
    if (v.srcObject !== s) { v.srcObject = s; if (s) v.play().catch(() => {}); }
    v.hidden = !s;
  }
  function docSetTool(t) { docTextEnd(true); docTool = docTool === t ? 'none' : t; renderDocs(); }
  // ---- signing: draw it once, then tap where it goes. Kept only in memory for this call.
  const sigPad = $('#sigpad'), sg = sigPad.getContext('2d'); let sigPts = [], sigDown = false;
  function sigReset() { const r = Math.min(2, devicePixelRatio || 1); sigPad.width = 600 * r; sigPad.height = 220 * r; sg.setTransform(sigPad.width / 600, 0, 0, sigPad.height / 220, 0, 0); sg.clearRect(0, 0, 600, 220); sigPts = []; $('#sigok').disabled = true; }
  const sigAt = e => { const r = sigPad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 600, (e.clientY - r.top) / r.height * 220]; };
  sigPad.addEventListener('pointerdown', e => { e.preventDefault(); try { sigPad.setPointerCapture(e.pointerId); } catch (_) {} sigDown = true; const p = sigAt(e); sigPts.push(p); sg.beginPath(); sg.moveTo(p[0], p[1]); sg.lineTo(p[0] + 0.1, p[1]); sg.stroke(); });
  sigPad.addEventListener('pointermove', e => { if (!sigDown) return; const p = sigAt(e); sigPts.push(p); sg.lineTo(p[0], p[1]); sg.stroke(); $('#sigok').disabled = sigPts.length < 6; });
  const sigUp = () => { sigDown = false; }; sigPad.addEventListener('pointerup', sigUp); sigPad.addEventListener('pointercancel', sigUp);
  function sigOpen() { $('#signsheet').hidden = false; sigReset(); sg.lineWidth = 3.2; sg.lineCap = 'round'; sg.lineJoin = 'round'; sg.strokeStyle = '#0b1b4d'; }
  $('#sigclear').addEventListener('click', () => { sigReset(); sg.lineWidth = 3.2; sg.lineCap = 'round'; sg.lineJoin = 'round'; sg.strokeStyle = '#0b1b4d'; });
  $('#sigok').addEventListener('click', () => {
    if (!sigPts.length) return;
    const xs = sigPts.map(p => p[0]), ys = sigPts.map(p => p[1]), pad = 6;
    const x0 = Math.max(0, Math.min(...xs) - pad), y0 = Math.max(0, Math.min(...ys) - pad), x1 = Math.min(600, Math.max(...xs) + pad), y1 = Math.min(220, Math.max(...ys) + pad);
    const r = sigPad.width / 600, c = document.createElement('canvas'), sc = Math.min(1, 500 / ((x1 - x0) * r));
    c.width = Math.max(1, Math.round((x1 - x0) * r * sc)); c.height = Math.max(1, Math.round((y1 - y0) * r * sc));
    c.getContext('2d').drawImage(sigPad, x0 * r, y0 * r, (x1 - x0) * r, (y1 - y0) * r, 0, 0, c.width, c.height);
    docSig = { im: c.toDataURL('image/png'), ar: Math.max(0.5, Math.min(12, c.width / c.height)) };
    $('#signsheet').hidden = true; docTextEnd(true); docTool = 'sign'; renderDocs(); note(T('Tap where your signature goes.'));
  });
  $('#docsign').addEventListener('click', () => { if (!docSig || docTool === 'sign') sigOpen(); else docSetTool('sign'); });

  // ---- save: a PDF with everything on it, made on this device
  let pdflib = null;
  function loadPdfLib() {
    if (pdflib) return pdflib;
    return (pdflib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(PDFLIB, location.href).href; s.onload = () => window.PDFLib ? ok(window.PDFLib) : no(new Error('pdf-lib')); s.onerror = () => { pdflib = null; no(new Error('pdf-lib')); }; document.head.append(s); }));
  }
  const b64bytes = u => Uint8Array.from(atob(u.slice(u.indexOf(',') + 1)), c => c.charCodeAt(0));
  const PDF_LATIN = /^[\x20-\x7e\xa0-\xff\n\r\t]*$/;
  function textPng(str, color, px, fam) {   // any language: draw the words to a picture so the PDF shows them as typed
    const c = document.createElement('canvas'), g = c.getContext('2d'), font = '600 ' + px + 'px ' + (fam || DOC_FONT);
    g.font = font; const lines = String(str).split('\n'); c.width = Math.max(1, Math.ceil(Math.max(...lines.map(l => g.measureText(l).width)))) + 4; c.height = Math.ceil(px * 1.25 * lines.length) + 2;
    g.font = font; g.fillStyle = color; g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l, 2, i * px * 1.25)); return { u: c.toDataURL('image/png'), w: c.width, h: c.height };
  }
  let saveFor = null;
  function docSaveAsk(d, send) {
    saveFor = { d, send }; $('#sv-act').checked = store.get('cher-docact') !== '0';
    $('#sv-h').textContent = send ? T('Send a copy') : T('Save as PDF'); $('#sv-go').textContent = send ? T('Send') : T('Save');
    $('#savesheet').hidden = false; $('#sv-go').focus();
  }
  $('#sv-go').addEventListener('click', () => {
    const x = saveFor; saveFor = null; $('#savesheet').hidden = true; if (!x || !docs.has(x.d.key)) return;
    store.set('cher-docact', $('#sv-act').checked ? '1' : '0'); docSave(x.d, x.send, $('#sv-act').checked);
  });
  async function docFingerprint(d) {
    if (!d.mine || !d.files || !d.files.length) return '';
    try { const parts = []; for (const f of d.files) parts.push(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())));
      const all = parts.length === 1 ? parts[0] : new Uint8Array(await crypto.subtle.digest('SHA-256', new Blob(parts))); return [...all].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (_) { return ''; }
  }
  async function docActivityPages(out, d, lib) {
    const { rgb, StandardFonts } = lib, font = await out.embedFont(StandardFonts.Helvetica), bold = await out.embedFont(StandardFonts.HelveticaBold);
    const W = 612, H = 792, M = 54; let pg = null, y = 0;
    const when = t => new Date(t).toLocaleString(UI === 'en' ? 'en-US' : UI, { dateStyle: 'medium', timeStyle: 'medium' });
    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } })();
    const newPage = () => { pg = out.addPage([W, H]); y = H - M; };
    const line = async (txt, size, b, color, indent) => {
      txt = String(txt); if (!pg || y < M + size * 2) newPage();
      const x = M + (indent || 0), maxW = W - M - x;
      if (PDF_LATIN.test(txt)) {
        const f = b ? bold : font; let words = txt.split(' '), cur = '';
        const lines = []; for (const w0 of words) { const t2 = cur ? cur + ' ' + w0 : w0; if (f.widthOfTextAtSize(t2, size) > maxW && cur) { lines.push(cur); cur = w0; } else cur = t2; } lines.push(cur);
        for (const l of lines) { if (y < M + size * 2) newPage(); pg.drawText(l, { x, y: y - size, size, font: f, color: color || rgb(0.07, 0.09, 0.15) }); y -= size * 1.45; }
      } else {
        const t = textPng(txt, '#111827', size * 3), im = await out.embedPng(b64bytes(t.u)), h = size * 1.25, w = Math.min(maxW, h * t.w / t.h);
        pg.drawImage(im, { x, y: y - h, width: w, height: w / (t.w / t.h) }); y -= size * 1.45;
      }
    };
    newPage();
    await line(T('Activity record'), 20, true);
    y -= 4;
    await line(T('Document: {0}', d.name), 11);
    await line(T('Saved {0} ({1}) by {2}', when(Date.now()), tz, meName()), 11);
    const people = [...new Set([meName(), ...members().map(nameOf), ...(d.log || []).map(e => e.name)])];
    await line(T('People in the call: {0}', people.join(', ')), 11);
    const fp = await docFingerprint(d); if (fp) { await line(T('Original file fingerprint (SHA-256):'), 9, false, rgb(0.35, 0.38, 0.45)); await line(fp, 8, false, rgb(0.35, 0.38, 0.45)); }
    y -= 8; pg.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: rgb(0.8, 0.82, 0.86) }); y -= 14;
    for (const e of d.log || []) await line(when(e.at) + '   ' + T(LOGTXT[e.k] || '{0}', e.name, e.a), 10, false, null, 0);
    y -= 12;
    await line(T('Made by Telegrf on the device of the person who saved it, from what that device saw during the call. Identities were not verified, so this is not an identity-checked audit trail.'), 8.5, false, rgb(0.35, 0.38, 0.45));
  }
  async function docBuildPdf(d, activity) {
    const { PDFDocument, rgb, BlendMode, LineCapStyle, degrees } = await loadPdfLib();
    let out = null, formDone = false; const imgFields = [];
    if (d.mine && d.pdf && d.files.length === 1) {
      try {
        out = await PDFDocument.load(await d.files[0].arrayBuffer(), { ignoreEncryption: true });
        if (d.fields.size) {
          const form = out.getForm();
          for (const f of d.fields.values()) {
            try {
              const fld = form.getField(f.n);
              if (f.t === 'tx') { const t = String(f.v || ''); if (PDF_LATIN.test(t)) fld.setText(f.mx ? t.slice(0, f.mx) : t); else { fld.setText(''); if (t) imgFields.push(f); } }
              else if (f.t === 'cb') { if (fld.check) f.v ? fld.check() : fld.uncheck(); }
              else if (f.t === 'rd') { if (f.v && fld.select) fld.select(f.ev); }
              else if (f.t === 'ch') { if (f.v && fld.select) fld.select(f.v); }
            } catch (_) { if (f.t === 'tx' && f.v) imgFields.push(f); }
          }
          try { form.flatten(); } catch (_) {}
          formDone = true;
        }
      } catch (_) { out = null; imgFields.length = 0; }
    }
    if (!out) {   // pictures of the pages (or blank pages) as the base
      out = await PDFDocument.create();
      for (let p = 0; p < d.n; p++) {
        const ar = d.ar[p] || 0.773, W = ar >= 1 ? 792 : 612, H = W / ar, pg = out.addPage([W, H]);
        if (d.board) pg.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(0.17, 0.29, 0.22) });
        if (d.pages[p]) { try { const im = await out.embedJpg(b64bytes(d.pages[p])); pg.drawImage(im, { x: 0, y: 0, width: W, height: H }); } catch (_) {} }
      }
    }
    const pages = out.getPages(), hex = c => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
    const imgCache = new Map(), embedPng = async u => { if (!imgCache.has(u)) imgCache.set(u, await out.embedPng(b64bytes(u))); return imgCache.get(u); };
    for (let p = 0; p < Math.min(d.n, pages.length); p++) {
      const pg = pages[p], box = pg.getCropBox ? pg.getCropBox() : { x: 0, y: 0, ...pg.getSize() }, rot = ((pg.getRotation().angle % 360) + 360) % 360;
      const cx = box.x, cy = box.y, W = box.width, H = box.height, DW = rot % 180 ? H : W;   // DW: width as it's seen on screen
      const at = (xn, yn) => rot === 90 ? [cx + yn * W, cy + xn * H] : rot === 180 ? [cx + (1 - xn) * W, cy + yn * H] : rot === 270 ? [cx + (1 - yn) * W, cy + (1 - xn) * H] : [cx + xn * W, cy + H - yn * H];
      const place = async (u, xn, yn, wn, hn) => {   // a picture whose top-left is at xn,yn on the page as seen
        const im = await embedPng(u), [x, y] = at(xn, yn + hn), w = wn * DW, h = hn * (rot % 180 ? W : H);
        pg.drawImage(im, rot ? { x: at(xn, yn)[0], y: at(xn, yn)[1], width: w, height: h, rotate: degrees(-rot) } : { x, y, width: w, height: h });
      };
      if (!formDone || imgFields.length) for (const f of d.fields.values()) {
        if (f.p !== p || (formDone && !imgFields.includes(f))) continue;
        const [x, y, w, h] = f.r;
        if (f.t === 'cb' || f.t === 'rd') { if (f.v) { const t = textPng('✓', '#111827', 40); await place(t.u, x + w * 0.1, y, h * 0.8 * (rot % 180 ? W : H) / DW * t.w / t.h, h * 0.9); } continue; }
        const v = String(f.v || ''); if (!v) continue;
        const t = textPng(v, '#111827', 48), hn = Math.min(h * 0.8, (f.ml ? 0.018 : h * 0.8)) * (f.ml ? v.split('\n').length : 1);
        const wn = hn * (rot % 180 ? W : H) / DW * t.w / t.h; await place(t.u, x + 0.003, y + (f.ml ? 0.004 : (h - hn) / 2), Math.min(wn, w * 1.6), hn);
      }
      for (const s of d.marks.values()) {
        if (s.p !== p || s.pts.length < 2 || s.live) continue;
        if (s.c === 'sign') { if (s.im) await place(s.im, s.pts[0] / 1000, s.pts[1] / 1000, s.sw / 1000, s.sw / 1000 / s.ar * DW / (rot % 180 ? W : H)); continue; }
        if (s.c === 'text') { const t = textPng(s.tx, inkFor(d, s.col), 60, docFont(d)), hn = (d.board ? DOC_SZ_BOARD : DOC_SZ).text[szOf(s)] * 1.25 * DW / (rot % 180 ? W : H); await place(t.u, s.pts[0] / 1000, s.pts[1] / 1000, hn * (rot % 180 ? W : H) / DW * t.w / t.h, hn); continue; }
        const hl = s.c === 'mark', th = (d.board ? DOC_SZ_BOARD : DOC_SZ)[szKind(s)][szOf(s)] * DW, col = hl ? rgb(...hlOf(s.col).map(c => c / 255)) : hex(inkFor(d, s.col));
        for (let i = 0; i + 3 < s.pts.length; i += 2) {
          const [x1, y1] = at(s.pts[i] / 1000, s.pts[i + 1] / 1000), [x2, y2] = at(s.pts[i + 2] / 1000, s.pts[i + 3] / 1000);
          pg.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: th, color: col, opacity: hl ? (d.board ? 0.35 : 0.45) : 1, lineCap: LineCapStyle.Round, blendMode: hl && !d.board ? BlendMode.Multiply : BlendMode.Normal });
        }
      }
    }
    if (activity) await docActivityPages(out, d, await loadPdfLib());
    return out.save({ useObjectStreams: false });
  }
  async function docSave(d, send, activity) {
    docTextEnd(true); if (document.activeElement && document.activeElement.classList.contains('docfld')) document.activeElement.blur();
    note(T('Making the PDF…'));
    docLog(d, 'me', send ? 'send' : 'save');
    let bytes; try { bytes = await docBuildPdf(d, activity); } catch (_) { note(T("Couldn't make the PDF. Try again."), 'warn'); return; }
    const name = (d.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Document') + '.pdf', blob = new Blob([bytes], { type: 'application/pdf' });
    if (send) { enqueue([fromFile(new File([blob], name, { type: 'application/pdf' }))]); note(T('Sending a copy to everyone in the call.')); return; }
    if (NATIVE) {
      try { const r = await nativeSavePhoto({ name, blob }); note(T('Saved to {0}.', r.location || T('Downloads'))); }
      catch (_) { note(T("Couldn't save the PDF. Check that the phone has free space."), 'warn'); }
      return;
    }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000); note(T('Saved "{0}".', name));
  }
  for (const [id, t] of [['#docpoint', 'point'], ['#docmark', 'mark'], ['#docpen', 'pen'], ['#doctext', 'text'], ['#docerase', 'erase'], ['#docmove', 'move']]) $(id).addEventListener('click', () => docSetTool(t));
  addEventListener('resize', () => { if (!$('#signsheet').hidden && !sigPts.length) sigReset(); });
  // v95: a row under the tools with the color and the size for the pen, the highlighter and typing (easy to reach on a phone)
  let docOptsFor = '';
  function docOpts() {
    const t = docTool === 'pen' || docTool === 'mark' || docTool === 'text' ? docTool : '', box = $('#docopts');
    box.hidden = !t; document.body.classList.toggle('docopts', !!t); if (!t) { docOptsFor = ''; return; }
    const cur = docs.get(docLay[0]), board = !!(cur && cur.board);
    if (docOptsFor !== t + board) {
      docOptsFor = t + board;
      const sy = $('#docsyms'); sy.innerHTML = ''; sy.hidden = !(board && t === 'text');
      if (board && t === 'text') for (const ch of ['×', '÷', '±', '−', '=', '√', 'π', '²', '³', '½', '≤', '≥', '≠', '°', '∞', 'θ', '→']) {
        const b = el('button', 'docsym', ch); b.type = 'button'; b.title = T('Type {0}', ch);
        b.addEventListener('pointerdown', e => e.preventDefault());   // keep typing where you were
        b.addEventListener('click', () => {
          const ed = docEditing; if (!ed) { note(T('Click on the board where you want to write first.')); return; }
          const i = ed.inp, a = i.selectionStart ?? i.value.length, z = i.selectionEnd ?? a;
          if (i.value.length - (z - a) + ch.length > i.maxLength) return;
          i.value = i.value.slice(0, a) + ch + i.value.slice(z); i.focus(); try { i.setSelectionRange(a + ch.length, a + ch.length); } catch (_) {}
        });
        sy.append(b);
      }
      if (board && t === 'text') {
        const dn = el('button', 'docsym docdone', T('Done')); dn.type = 'button';
        dn.addEventListener('pointerdown', e => e.preventDefault());
        dn.addEventListener('click', () => { docTextEnd(true); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); setTimeout(boardTypeCheck, 0); });
        sy.prepend(dn);
      }
      $('#docoptl').textContent = t === 'pen' ? T('Draw') : t === 'mark' ? T('Highlight') : T('Type');
      const cols = $('#doccolors'), sizes = $('#docsizes'); cols.innerHTML = ''; sizes.innerHTML = '';
      (t === 'mark' ? DOC_HL.map(c => 'rgb(' + c.join(',') + ')') : board ? DOC_CHALK : DOC_INKS).forEach((c, i) => {
        const b = el('button', 'docink-dot'); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', T('Color') + ' ' + (i + 1)); b.addEventListener('pointerdown', e => e.preventDefault());
        b.addEventListener('click', () => {
          if (t === 'mark') docHl = i; else { docInk = i; if (docEditing) { docEditing.col = i; docEditing.inp.style.color = inkFor(docEditing.d, i); docEditing.inp.focus(); } }
          docOpts();
        });
        cols.append(b);
      });
      [T('Thin'), T('Medium'), T('Thick')].forEach((nm, z) => {
        const b = el('button', 'docsz'); b.type = 'button'; b.addEventListener('pointerdown', e => e.preventDefault()); b.setAttribute('aria-label', nm); b.title = nm; b.append(el('i', 'docszdot z' + z));
        b.addEventListener('click', () => {
          docSz[t] = z;
          if (t === 'text' && docEditing) { const v = docViewEls.find(x => x.key === docEditing.d.key); docEditing.z = z; if (v) docEditing.inp.style.fontSize = docW({ c: 'text', z }, v.w, docEditing.d) + 'px'; docEditing.inp.focus(); }
          docOpts();
        });
        sizes.append(b);
      });
    }
    const ci = t === 'mark' ? docHl : docInk;
    document.querySelectorAll('#doccolors .docink-dot').forEach((b, i) => b.classList.toggle('on', i === ci));
    document.querySelectorAll('#docsizes .docsz').forEach((b, i) => b.classList.toggle('on', i === docSz[t]));
    const col = t === 'mark' ? 'rgb(' + hlOf(docHl).join(',') + ')' : inkFor(cur, docInk);
    document.querySelectorAll('#docsizes .docszdot').forEach(i => { i.style.background = col; });
  }
  $('#docundo').addEventListener('click', docDoUndo);
  $('#docredo').addEventListener('click', docDoRedo);
  $('#docclear').addEventListener('click', () => {
    const d = docs.get(docLay[0]); if (!d) return;
    const back = []; for (const [sk, s] of d.marks) if (s.p === d.page) { back.push([sk, s]); d.marks.delete(sk); }
    if (!back.length) return;
    docDid({ k: d.key, p: d.page, back });
    sendAll({ t: 'dclr', k: d.key, p: d.page }, DOC_PROTO); docKick();
  });
  $('#docsplit').addEventListener('click', () => {
    if (docLay.length > 1) docSetLay([docLay[0]]);
    else { const other = [...docs.keys()].reverse().find(k => k !== docLay[0]); if (other) docSetLay([docLay[0], other]); }
  });
  $('#docadd').addEventListener('click', docAsk);
  $('#docmin').addEventListener('click', () => { docTextEnd(true); docMin = true; renderDocs(); });
  $('#docpillgo').addEventListener('click', () => { docMin = false; renderDocs(); });
  // v102: one clear way out of documents and chalkboards: Close (Minimize keeps them a tap away)
  $('#docx').addEventListener('click', () => docCloseAll());
  $('#docpillx').addEventListener('click', () => docCloseAll());
  $('#mdoc').addEventListener('click', () => { closeMore(); if (docs.size && docMin) { docMin = false; renderDocs(); } else docAsk(); });
  $('#vdoc').addEventListener('click', () => { if (docs.size && docMin) { docMin = false; renderDocs(); } else docAsk(); });
  docWide.addEventListener ? docWide.addEventListener('change', renderDocs) : docWide.addListener(renderDocs);
  addEventListener('keydown', e => {
    if (docBox.hidden || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.nodeName) || '') || (e.target && e.target.isContentEditable)) return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); docDoUndo(); return; }
    if ((e.ctrlKey || e.metaKey) && ((e.shiftKey && (e.key === 'z' || e.key === 'Z')) || e.key === 'y' || e.key === 'Y')) { e.preventDefault(); docDoRedo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    const d = docs.get(docLay[0]); if (!d) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); docGo(d, d.page + 1); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); docGo(d, d.page - 1); }
  });

  // ======================= v71: Business: profile, QR poster, waiting room =======================
  const isBiz = () => store.get('cher-mode') === 'business';
  const bizInfo = () => { let b = {}; try { b = JSON.parse(store.get('cher-biz') || '{}') || {}; } catch (_) {} return { n: clean(b.n, 40), k: clean(b.k, 40), h: clean(b.h, 60), w: clean(b.w, 80), s: svcList(b.s) }; };
  const svcList = a => (Array.isArray(a) ? a : []).map(x => clean(x, 60)).filter(Boolean).slice(0, 12);
  const BIZF = [['n', 'bizname'], ['k', 'bizkind'], ['h', 'bizhours'], ['w', 'bizweb']];
  function loadBizForm() { const b = bizInfo(); for (const [k, id] of BIZF) $('#' + id).value = b[k]; $('#bizsvc').value = b.s.join('\n'); $('#bizgreet').value = store.get('cher-greet') || ''; $('#bizquick').value = store.get('cher-quick') || ''; $('#pref-wait').checked = store.get('cher-wait') !== '0'; }
  function saveBiz() {
    const b = {}; for (const [k, id2] of BIZF) b[k] = clean($('#' + id2).value, k === 'w' ? 80 : k === 'h' ? 60 : 40);
    if (b.w && !/^https?:\/\//i.test(b.w) && /\./.test(b.w)) b.w = 'https://' + b.w;
    b.s = svcList($('#bizsvc').value.split('\n'));
    store.set('cher-biz', JSON.stringify(b)); sendProfile(false);
  }
  for (const [, id] of BIZF) $('#' + id).addEventListener('change', saveBiz);
  $('#bizsvc').addEventListener('change', saveBiz);
  $('#bizgreet').addEventListener('change', e => store.set('cher-greet', clean(e.target.value, 300)));
  $('#bizquick').addEventListener('change', e => { store.set('cher-quick', String(e.target.value || '').slice(0, 3000)); quickShow(); });
  $('#pref-wait').addEventListener('change', e => store.set('cher-wait', e.target.checked ? '1' : '0'));
  // What other people see: a "Business" line under the name, and the details once in the chat.
  const bizPayload = () => { if (!isBiz()) return undefined; const b = bizInfo(); if (!b.s.length) delete b.s; return b.n || b.k || b.h || b.w || b.s ? b : undefined; };
  function gotBiz(L, b) {
    if (!b || typeof b !== 'object') { L.biz = null; return; }
    const nb = { n: clean(b.n, 40), k: clean(b.k, 40), h: clean(b.h, 60), w: /^https?:\/\/[^\s<>"']+$/i.test(String(b.w || '')) ? clean(b.w, 80) : '', s: svcList(b.s) };
    const fresh = !L.biz || JSON.stringify(L.biz) !== JSON.stringify(nb); L.biz = nb;
    if (fresh && (nb.n || nb.k)) {
      const li = document.createElement('li'); li.className = 'sys bizline';
      const b2 = document.createElement('b'); b2.textContent = '✓ ' + (nb.n || nameOf(L)); li.append(b2);
      for (const t of [nb.k, nb.h && T('Hours: {0}', nb.h)]) if (t) { li.append(document.createElement('br'), t); }
      if (nb.w) { const a = document.createElement('a'); a.href = nb.w; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = nb.w.replace(/^https?:\/\//, ''); li.append(document.createElement('br'), a); }
      if (nb.s.length) { const h = el('span', 'bizsvch', T('Services')); const ul = el('ul', 'bizsvc'); for (const x of nb.s) ul.append(el('li', '', x)); li.append(h, ul); }
      msgs.append(li); scrollChat();
    }
  }
  const bizSub = L => L && L.biz && (L.biz.n || L.biz.k) ? T('Business') + (L.biz.k ? ' · ' + L.biz.k : '') : '';

  // ======================= v109: business quick wins =======================
  // Greeting message: sent once, in the chat, when a customer connects to a business.
  const greeted = new Set();
  function bizGreetSoon(L) {
    if (!isBiz() || L.dialer || L.rejoin || greeted.has(L.id)) return;
    const g = clean(store.get('cher-greet') || '', 300); if (!g) return;
    greeted.add(L.id);
    setTimeout(() => {
      if (!L.member || L.gone || !live(L) || !(L.proto >= 4) || members().length !== 1) return;
      const id = uid(); sendTo(L, { t: 'msg', id, text: g, lang: writeLang() });
      const mine = bubble(g, true); mine.dataset.key = peer.id + '/' + id; mine._text = g; scrollChat(true);
    }, 1500);
  }
  // Quick replies: saved answers, one per line in Settings. Tapping one puts it in the message box to check and send.
  const quickList = () => String(store.get('cher-quick') || '').split('\n').map(x => clean(x, 300)).filter(Boolean).slice(0, 20);
  function quickShow() { const b = $('#attquick'); if (b) b.hidden = !quickList().length; }
  function openQuick() {
    const list = quickList(); if (!list.length) return;
    const wrap = el('div', 'sheetwrap askcard'), sh = el('div', 'sheet quicksheet'); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
    const head = el('div', 'sheethead'); head.append(el('h2', '', T('Quick replies')));
    const x = el('button', 'gear'); x.type = 'button'; x.setAttribute('aria-label', T('Close')); x.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener('click', () => wrap.remove()); head.append(x); sh.append(head);
    const ul = el('div', 'quicklist');
    for (const q of list) { const b = el('button', 'quickitem', q); b.type = 'button'; b.addEventListener('click', () => { wrap.remove(); box.value = (box.value.trim() ? box.value.replace(/\s*$/, ' ') : '') + q; grow(); setComposerMode(); box.focus(); }); ul.append(b); }
    const ed = el('button', 'quiet', T('Edit quick replies')); ed.type = 'button';
    ed.addEventListener('click', () => { wrap.remove(); openSettings(); setTimeout(() => { const f = $('#bizquick'); if (f) { const g = f.closest('details'); if (g) g.open = true; f.scrollIntoView({ block: 'center' }); f.focus(); } }, 150); });
    sh.append(ul, ed); wrap.append(sh); wrap.addEventListener('click', e => { if (e.target === wrap) wrap.remove(); });
    document.body.append(wrap);
  }
  $('#attquick').addEventListener('click', () => { $('#attmenu').hidden = true; openQuick(); });
  setTimeout(() => { try { quickShow(); } catch (_) {} }, 0);

  // Contact labels and private notes. They stay on this device, inside the contact.
  const CT_TAGS = { new: 'New customer', regular: 'Regular', vip: 'VIP', paid: 'Paid', owes: 'Owes money', follow: 'Follow up', work: 'Work', family: 'Family', friend: 'Friend' };
  const tagName = k => CT_TAGS[k] ? T(CT_TAGS[k]) : '';
  function tagChip(c) { if (!c || !CT_TAGS[c.tag]) return null; const t = el('span', 'ctag ctag-' + c.tag, tagName(c.tag)); return t; }
  let bookTag = '';
  function renderBookTags() {
    const row = $('#booktags'); row.textContent = '';
    const used = Object.keys(CT_TAGS).filter(k => contacts.some(c => c.tag === k));
    if (bookTag && !used.includes(bookTag)) bookTag = '';
    row.hidden = !used.length; if (!used.length) return;
    for (const k of [''].concat(used)) {
      const b = el('button', 'btag' + (k ? ' ctag-' + k : '') + (k === bookTag ? ' on' : ''), k ? tagName(k) : T('All')); b.type = 'button';
      b.setAttribute('aria-pressed', String(k === bookTag));
      b.addEventListener('click', () => { bookTag = k; renderBook(); }); row.append(b);
    }
  }
  // When someone you saved connects, show your label and note for them (only on your screen).
  function showCtNote(L) {
    if (!L || !L.member || L.ctNoted || !L.num || act) return;
    const c = contactOf(L.num); if (!c || !(c.note || CT_TAGS[c.tag])) return;
    L.ctNoted = true;
    const li = el('li', 'sys ctnoteline'); const b = el('b', '', contactLabel(c)); li.append(b);
    if (CT_TAGS[c.tag]) li.append(' · ', tagName(c.tag));
    if (c.note) li.append(document.createElement('br'), T('Your note: {0}', c.note));
    msgs.append(li); scrollChat();
  }

  // Schedule a call: a calendar invite with your Telegrf link. At that time they open the link and it calls you.
  let schedFor = null;
  function openSched(c) {
    schedFor = c || null;
    const d = new Date(Date.now() + 86400000), z = n => String(n).padStart(2, '0');
    $('#scheddate').value = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; $('#schedtime').value = '10:00';
    $('#schednote').value = ''; $('#schederr').hidden = true;
    $('#schedwho').textContent = c ? T('Send {0} a calendar invite. At that time they tap the link in it to call you.', contactLabel(c)) : T('Send a calendar invite. At that time they tap the link in it to call you.');
    $('#schedsheet').hidden = false; $('#scheddate').focus();
  }
  function schedErr(t) { const e = $('#schederr'); e.textContent = t; e.hidden = !t; }
  function icsText(v) { return String(v).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
  function icsFold(line) { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); } out.push(s); return out.join('\r\n'); }
  function schedBuild() {
    if (!myNum) { schedErr(T('Get your Telegrf number first. It is on the home screen.')); return null; }
    const dv = $('#scheddate').value, tv = $('#schedtime').value;
    const start = dv && tv ? new Date(dv + 'T' + tv) : null;
    if (!start || isNaN(start)) { schedErr(T('Pick a day and a time.')); return null; }
    if (start.getTime() < Date.now() - 60000) { schedErr(T('Pick a time that hasn\'t passed yet.')); return null; }
    schedErr('');
    const mins = Math.max(5, Math.min(240, +$('#schedlen').value || 30)), end = new Date(start.getTime() + mins * 60000);
    const me = (isBiz() && bizInfo().n) || myName.trim() || 'Telegrf', link = numLink(), about = clean($('#schednote').value, 80);
    const when = start.toLocaleString([], { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const summary = about ? about + ' · ' + T('Telegrf call with {0}', me) : T('Telegrf call with {0}', me);
    const desc = T('At {0}, open this link to call {1} on Telegrf: {2}', when, me, link) + '\n' + T('Or call {0} on telegrf.com', fmtNum(myNum));
    const u = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pantha Labs//Telegrf//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
      'UID:' + uid() + '-' + start.getTime() + '@telegrf.com', 'DTSTAMP:' + u(new Date()), 'DTSTART:' + u(start), 'DTEND:' + u(end),
      'SUMMARY:' + icsText(summary), 'DESCRIPTION:' + icsText(desc), 'LOCATION:' + icsText(link), 'URL:' + link,
      'BEGIN:VALARM', 'TRIGGER:-PT10M', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsText(summary), 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].map(icsFold).join('\r\n') + '\r\n';
    const z = n => String(n).padStart(2, '0'), name = `Telegrf call ${start.getFullYear()}-${z(start.getMonth() + 1)}-${z(start.getDate())} ${z(start.getHours())}-${z(start.getMinutes())}.ics`;
    return { name, blob: new Blob([ics], { type: 'text/calendar' }), text: T('Telegrf call with {0}', me) + ' · ' + when + '\n' + T('At that time, open this link to call: {0}', link), when };
  }
  async function saveOut(name, blob, quietOk) {
    if (NATIVE) { const r = await nativeSavePhoto({ name, blob }); if (!quietOk) note(T('Saved to {0}.', r.location || T('Downloads'))); return r; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000); if (!quietOk) note(T('Saved "{0}".', name)); return null;
  }
  async function shareOut(v) {
    if (NATIVE) { const r = await nativeSavePhoto(v); await nat('shareFile', { uri: r.uri, mime: r.mime || v.blob.type }); return true; }
    let file = null; try { file = new File([v.blob], v.name, { type: v.blob.type }); } catch (_) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: v.name, text: v.text }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; } }
    if (navigator.share) { try { await navigator.share({ title: v.name, text: v.text }); return true; } catch (e) { if (e && e.name === 'AbortError') return true; } }
    try { await navigator.clipboard.writeText(v.text); note(T('Invite copied. Paste it into a text or email.')); } catch (_) {}
    await saveOut(v.name, v.blob, true); return true;
  }
  $('#schedclose').addEventListener('click', () => { $('#schedsheet').hidden = true; });
  $('#schedsheet').addEventListener('click', e => { if (e.target.id === 'schedsheet') $('#schedsheet').hidden = true; });
  $('#schedsend').addEventListener('click', async () => { const v = schedBuild(); if (!v) return; try { await shareOut(v); $('#schedsheet').hidden = true; } catch (_) { schedErr(T("Couldn't share the invite. Try Add to my calendar instead.")); } });
  $('#schedmine').addEventListener('click', async () => {
    const v = schedBuild(); if (!v) return;
    try { if (NATIVE) await shareOut(v); else await saveOut(v.name, v.blob, true); $('#schedsheet').hidden = true; note(T('Open the invite file to add it to your calendar.')); }
    catch (_) { schedErr(T("Couldn't save the invite. Check that the phone has free space.")); }
  });
  $('#bizsched').addEventListener('click', () => openSched(null));
  $('#ctsched').addEventListener('click', () => { const c = editing && contactOf(editing); $('#contactsheet').hidden = true; openSched(c || null); });

  // Save a call transcript: the captions shown on this phone, with names and times. Kept only on this device.
  async function saveTranscript() {
    const log = caps.log; if (!log.length) return;
    const d = new Date(log[0].at), z = n => String(n).padStart(2, '0');
    const t = x => { const q = new Date(x); return z(q.getHours()) + ':' + z(q.getMinutes()); };
    const who = [...new Set(log.map(l => l.who))].join(', ');
    const lines = [T('Telegrf call transcript'), d.toLocaleString([], { dateStyle: 'full', timeStyle: 'short' }), T('With: {0}', who), T('Captions show what the others said, so your own words are not included.'), ''];
    for (const l of log) lines.push('[' + t(l.at) + '] ' + l.who + ': ' + l.text);
    const name = `Telegrf transcript ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}.txt`;
    try { await saveOut(name, new Blob([lines.join('\n') + '\n'], { type: 'text/plain' })); caps.saved = log.length; sendAll({ t: 'trsaved' }); }
    catch (_) { note(T("Couldn't save the transcript. Check that the phone has free space."), 'warn'); }
  }
  $('#capsave').addEventListener('click', saveTranscript);
  function transcriptAsk() {
    const n = caps.log.length - (caps.saved || 0); if (n <= 0) { caps.log = []; caps.saved = 0; return; }
    const keep = caps.log.slice(); caps.log = []; caps.saved = 0; $('#capsave').hidden = true;
    askCard(T('Save the transcript?'), T('The captions from this call can be saved as a text file on this device.'), [
      { label: T("Don't save"), quiet: true },
      { label: T('Save'), fn: () => { caps.log = keep; saveTranscript().then(() => { caps.log = []; caps.saved = 0; }); } }]);
  }

  // ---------- QR poster: print it or post it, people scan it to call you ----------
  async function makePoster() {
    if (!myNum) { note(T('Get your Telegrf number first. It is on the home screen.'), 'warn'); return; }
    const b = bizInfo(), link = numLink(), W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#1b1036'); bg.addColorStop(1, '#0b0e14'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W * 0.2, 160, 40, W * 0.2, 160, 900); glow.addColorStop(0, 'rgba(242,106,28,.45)'); glow.addColorStop(1, 'rgba(242,106,28,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    const F = (w, px) => `${w} ${px}px "Plus Jakarta Sans",system-ui,sans-serif`, center = (t, y, px, w, col) => { g.font = F(w, px); g.fillStyle = col; g.textAlign = 'center'; let s = px; while (g.measureText(t).width > W - 140 && s > 20) { s -= 4; g.font = F(w, s); } g.fillText(t, W / 2, y); };
    let y = 150;
    if (myPhoto) { const im = new Image(); im.src = myPhoto; await im.decode().catch(() => {}); g.save(); g.beginPath(); g.arc(W / 2, y + 90, 110, 0, 7); g.clip(); const s = Math.max(220 / im.width, 220 / im.height); g.drawImage(im, W / 2 - im.width * s / 2, y + 90 - im.height * s / 2, im.width * s, im.height * s); g.restore(); y += 250; }
    center(b.n || myName.trim() || 'Telegrf', y + 40, 92, 800, '#ffffff'); y += 90;
    if (b.k) { center(b.k, y + 30, 44, 600, 'rgba(255,255,255,.75)'); y += 60; }
    center(T('Call us on Telegrf'), y + 80, 64, 800, '#ff8a3d'); y += 120;
    const qbox = document.createElement('div'); new QRCode(qbox, { text: link, width: 560, height: 560, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    const qsrc = qbox.querySelector('canvas') || qbox.querySelector('img'); await new Promise(r => setTimeout(r, 60));
    g.fillStyle = '#fff'; g.beginPath(); g.roundRect(W / 2 - 320, y, 640, 640, 40); g.fill(); g.drawImage(qsrc, W / 2 - 280, y + 40, 560, 560); y += 700;
    center(T("Scan with your phone's camera. No app or account needed."), y + 20, 36, 600, 'rgba(255,255,255,.8)'); y += 70;
    center(T('Or call {0} on telegrf.com', fmtNum(myNum)), y + 20, 40, 700, '#ffffff'); y += 70;
    if (b.h) center(T('Hours: {0}', b.h), y + 20, 36, 600, 'rgba(255,255,255,.75)');
    g.font = F(700, 34); g.fillStyle = 'rgba(255,255,255,.55)'; g.textAlign = 'center'; g.fillText('telegrf.com', W / 2, H - 70);
    const url = c.toDataURL('image/png'); $('#posterimg').src = url; $('#posterdl').href = url; $('#posterdl').download = (b.n || 'telegrf') .replace(/[^\w -]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-qr-poster.png';
    $('#postersheet').hidden = false;
  }
  $('#bizposter').addEventListener('click', () => { closeSheets(); makePoster(); });
  $('#postershare').addEventListener('click', async () => {
    try { const blob = await (await fetch($('#posterimg').src)).blob(), f = new File([blob], $('#posterdl').download, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: T('Call us on Telegrf') }); return; } } catch (_) {}
    $('#posterdl').click();
  });

  // ---------- waiting room: while you're with a customer, new callers wait in line instead of being turned away ----------
  const waitQ = [];
  const waitOn = () => isBiz() && store.get('cher-wait') !== '0';
  const inWait = L => waitQ.includes(L);
  function joinWait(L) {
    if (inWait(L)) return; waitQ.push(L); L.gated = true; clearTimeout(L.askTimer);
    tellLine(); renderWait(); buzz([40]); playSound(TEXT_SOUND, vol('ring'));
    note(T('{0} is waiting to talk to you.', nameOf(L)));
  }
  function tellLine() { waitQ.forEach((L, i) => { if (live(L)) sendTo(L, { t: 'wait', pos: i + 1 }); }); }
  function leaveWait(L) { const i = waitQ.indexOf(L); if (i < 0) return; waitQ.splice(i, 1); tellLine(); renderWait(); }
  function renderWait() {
    const n = waitQ.filter(L => !L.gone).length, b = $('#waitpill'); b.hidden = !n || !inSession; $('#waitcount').textContent = n === 1 ? T('1 waiting') : T('{0} waiting', n);
    const list = $('#waitlist'); if (!list) return; list.innerHTML = '';
    waitQ.forEach((L, i) => { const row = document.createElement('div'); row.className = 'waitrow';
      const nm = document.createElement('span'); nm.textContent = (i + 1) + '. ' + nameOf(L) + (L.numOk && L.num ? ' · ' + fmtNum(L.num) : '');
      const yes = document.createElement('button'); yes.type = 'button'; yes.textContent = T('Let in'); yes.addEventListener('click', () => { leaveWait(L); $('#waitsheet').hidden = true; acceptIncoming(L); });
      const no = document.createElement('button'); no.type = 'button'; no.className = 'ghost'; no.textContent = T('Remove'); no.addEventListener('click', () => { leaveWait(L); declineIncoming(L); });
      row.append(nm, yes, no); list.append(row); });
    if (!n) $('#waitsheet').hidden = true;
  }
  $('#waitpill').addEventListener('click', () => { renderWait(); $('#waitsheet').hidden = false; });
  // When the call ends, the next person in line is offered right away.
  function waitNext() {
    while (waitQ.length && (waitQ[0].gone || waitQ[0].member)) waitQ.shift();
    const L = waitQ.shift(); renderWait(); tellLine(); if (!L) return;
    L.gated = false; askQueue.push(L); nextAsk();
  }
  // The caller's side: "You're in line"
  function gotWait(L, m) {
    if (!L.dialer || L.member) return; const pos = Math.max(1, Math.min(99, +m.pos || 1));
    clearTimeout(L.acceptTimer); L.acceptTimer = setTimeout(() => { if (!L.member && !L.gone) { dropLink(L); setConnecting(false); note(T("You've been waiting a long time. Try again later."), 'warn'); } }, 45 * 60000);
    note(pos === 1 ? T("You're next in line. {0} will let you in soon.", nameOf(L)) : T("You're in line: number {0}. {1} will let you in soon.", pos, nameOf(L)));
  }

  // ---------- money requests: a card with Pay buttons for Cash App, Venmo or PayPal ----------
  // Telegrf never touches the money: the buttons just open the payment app with the amount filled in.
  // People add their own payment names in Settings; they're only shared when they send a request.
  const PAY_RE = { cash: /^[A-Za-z][A-Za-z0-9_]{0,19}$/, venmo: /^[A-Za-z0-9_-]{2,30}$/, paypal: /^[A-Za-z0-9]{1,20}$/ };
  const payNames = () => { let p = {}; try { p = JSON.parse(localStorage.getItem('cher-pay') || '{}') || {}; } catch (_) {} const o = {}; for (const k in PAY_RE) if (typeof p[k] === 'string' && PAY_RE[k].test(p[k])) o[k] = p[k]; return o; };
  const money = n => '$' + (Math.round(n * 100) / 100).toFixed(2);
  function payLinks(m) {
    const a = (Math.round(m.amt * 100) / 100).toFixed(2), note = encodeURIComponent(m.note || '');
    const out = [];
    if (m.cash) out.push(['Cash App', 'https://cash.app/$' + m.cash + '/' + a]);
    if (m.venmo) out.push(['Venmo', 'https://venmo.com/' + m.venmo + '?txn=pay&amount=' + a + (note ? '&note=' + note : '')]);
    if (m.paypal) out.push(['PayPal', 'https://paypal.me/' + m.paypal + '/' + a + 'USD']);
    return out;
  }
  function payCard(m, mine, L) {
    const li = document.createElement('li'); li.className = 'msg payreq ' + (mine ? 'me' : 'them');
    const top = document.createElement('div'); top.className = 'paytop';
    const ic = document.createElement('span'); ic.className = 'payic'; ic.textContent = '$';
    const t = document.createElement('div'); t.className = 'paytxt';
    const b = document.createElement('b'); b.textContent = mine ? T('You requested {0}', money(m.amt)) : T('{0} requested {1}', nameOf(L), money(m.amt));
    t.append(b); if (m.note) { const s = document.createElement('span'); s.textContent = m.note; t.append(s); }
    top.append(ic, t); li.append(top);
    if (!mine) {
      const row = document.createElement('div'); row.className = 'paybtns';
      for (const [name, url] of payLinks(m)) { const a = document.createElement('a'); a.className = 'paybtn'; a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = T('Pay with {0}', name);
        a.addEventListener('click', e => { if (NATIVE) { e.preventDefault(); window.open(url, '_system'); } }); row.append(a); }
      li.append(row);
      if (!(L && L.numOk && contactOf(L.num))) { const w = document.createElement('small'); w.className = 'paywarn'; w.textContent = T('Only pay people you know and trust. Telegrf never asks you for money.'); li.append(w); }
    } else {
      const s = document.createElement('small'); s.className = 'paywarn'; s.textContent = T('They can pay with: {0}', payLinks(m).map(x => x[0]).join(', ')); li.append(s);
    }
    msgs.append(li); scrollChat(); lastSender = null;
    return li;
  }
  function gotPayReq(L, m) {
    const amt = +m.amt; if (!(amt > 0 && amt < 10000)) return;
    const r = { amt, note: typeof m.note === 'string' ? m.note.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60) : '' };
    for (const k in PAY_RE) if (typeof m[k] === 'string' && PAY_RE[k].test(m[k])) r[k] = m[k];
    if (!payLinks(r).length) return;
    if (m.id) { const key = L.id + '/' + String(m.id).slice(0, 40); if (seenMsgs.has(key)) return; seenMsgs.add(key); }
    const li = payCard(r, false, L); if (m.id) li.dataset.key = L.id + '/' + String(m.id).slice(0, 40); li.dataset.from = L.id;
    if (isGroup()) senderLabel(li, L);
    messageAlert(); notifyNew();
  }
  function openPayReq() {
    const p = payNames();
    $('#paysetup').hidden = !!Object.keys(p).length; $('#payform').hidden = !Object.keys(p).length;
    $('#payamt').value = ''; $('#paynote').value = ''; $('#paysheet').hidden = false;
    $('#payvia').textContent = Object.keys(p).length ? T('They can pay with: {0}', [p.cash && 'Cash App', p.venmo && 'Venmo', p.paypal && 'PayPal'].filter(Boolean).join(', ')) : '';
    if (Object.keys(p).length) setTimeout(() => $('#payamt').focus(), 50);
  }
  $('#paysend').addEventListener('click', () => {
    const amt = Math.round(parseFloat(String($('#payamt').value).replace(/[^0-9.]/g, '')) * 100) / 100;
    if (!(amt >= 0.01 && amt < 10000)) { $('#payamt').focus(); return; }
    const memo = $('#paynote').value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 60), id = uid();
    const m = Object.assign({ t: 'payreq', id, amt, note: memo }, payNames());
    let sent = 0; for (const L of members()) if (live(L) && L.proto >= 18) { sendTo(L, m); sent++; }
    $('#paysheet').hidden = true;
    if (!sent) { noteUpdate(T('The other person needs to update Telegrf to get money requests.')); return; }
    const li = payCard(m, true); li.dataset.key = peer.id + '/' + id;
  });
  $('#payclose').addEventListener('click', () => { $('#paysheet').hidden = true; });
  $('#paysettings').addEventListener('click', () => { $('#paysheet').hidden = true; openSettings(); setTimeout(() => { const el = $('#pay-cash'); if (el) { const g = el.closest('details'); if (g) g.open = true; el.scrollIntoView({ block: 'center' }); el.focus(); } }, 150); });
  // The paperclip: a small menu with "Photo or file" and "Request money".
  { const att = document.querySelector('.composer .attach'), menu = $('#attmenu');
    $('#session').append(menu);   // a layer of the call screen, so the message panel can't clip it
    att.addEventListener('click', e => { if (e.target.id === 'attach') return; e.preventDefault(); menu.hidden = !menu.hidden; });
    $('#attfile').addEventListener('click', () => { menu.hidden = true; $('#attach').click(); });
    $('#attpay').addEventListener('click', () => { menu.hidden = true; openPayReq(); });
    document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && !att.contains(e.target)) menu.hidden = true; }); }
  // Settings: your payment names
  for (const k of ['cash', 'venmo', 'paypal']) {
    const el = $('#pay-' + k); el.value = payNames()[k] || '';
    el.addEventListener('change', () => {
      let v = el.value.trim().replace(/^[$@]/, '').replace(/^https?:\/\/(www\.)?(cash\.app\/\$?|venmo\.com\/(u\/)?|paypal\.me\/)/i, '').replace(/\/.*$/, '');
      let p = {}; try { p = JSON.parse(localStorage.getItem('cher-pay') || '{}') || {}; } catch (_) {}
      if (!v) delete p[k]; else if (PAY_RE[k].test(v)) p[k] = v; else { note(T("That doesn't look like a valid name for {0}.", { cash: 'Cash App', venmo: 'Venmo', paypal: 'PayPal' }[k]), 'warn'); el.value = p[k] || ''; return; }
      el.value = v; try { localStorage.setItem('cher-pay', JSON.stringify(p)); } catch (_) {}
    });
  }

  // ---------- voice notes ----------
  // Recorded in the browser, then sent like a small file to everyone, so they get the same resume-after-reconnect.
  const MIC_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const CAM_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.TelegrfFX && window.TelegrfFX.ok);
  const MAX_VOICE = 5 * 60;   // seconds
  let rec = null;

  function setComposerMode() {
    const recording = !!rec, hasText = !!box.value.trim();
    $('#rec').hidden = !recording; box.hidden = recording; $('.attach').hidden = recording || (!flags.photos && !flags.files);
    $('#cambtn').hidden = recording || !CAM_OK || (!flags.photos && !flags.files);
    // The voice-note button sits in the middle of the bottom panel and stays put while you type;
    // the send arrow appears inside the message box once there's something to send.
    const micOk = MIC_OK && flags.voice;
    $('#mic').hidden = !micOk || recording; $('#sendmsg').hidden = micOk && !hasText && !recording;
    $('#sendmsg').setAttribute('aria-label', recording ? T('Send voice note') : T('Send message'));
  }
  function pickMime() {
    // MP4/AAC plays everywhere (including iPhone); WebM/Opus is the fallback on browsers that can't record MP4.
    for (const t of ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']) {
      try { if (MediaRecorder.isTypeSupported(t)) return t; } catch (_) {}
    }
    return '';
  }
  async function startRecording() {
    if (rec || !chatReady()) return;
    let stream;
    try { stream = voiceStream(await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })); }
    catch (e) {
      note(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
        ? T('Telegrf needs permission to use the microphone. Allow it in your browser or phone settings, then tap the microphone again.')
        : e && e.name === 'NotFoundError' ? 'No microphone was found on this device.'
        : T("Couldn't start the microphone. Another app may be using it."), 'warn');
      return;
    }
    const mime = pickMime();
    let mr;
    try { mr = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined); }
    catch (_) { mr = new MediaRecorder(stream); }
    const r = { mr, stream, chunks: [], start: Date.now(), mime: mr.mimeType || mime || 'audio/webm', lastPing: 0 };
    mr.ondataavailable = e => { if (e.data && e.data.size) r.chunks.push(e.data); };
    mr.start(250);
    rec = r;
    r.timer = setInterval(tickRec, 250); tickRec();
    awake(true); setComposer();
    buzz(20);
  }
  function tickRec() {
    if (!rec) return;
    const secs = (Date.now() - rec.start) / 1000;
    $('#rectime').textContent = fmtDur(secs);
    if (Date.now() - rec.lastPing > 2500) { rec.lastPing = Date.now(); sendAll({ t: 'typing', rec: 1 }); }
    if (secs >= MAX_VOICE) stopRecording(true);
  }
  function stopRecording(send) {
    const r = rec; if (!r) return;
    rec = null; clearInterval(r.timer);
    const secs = Math.round((Date.now() - r.start) / 1000);
    r.mr.onstop = () => {
      r.stream.getTracks().forEach(t => t.stop());
      if (!send) return;
      if (secs < 1 || !r.chunks.length) { note(T('That voice note was too short to send. Tap the microphone, talk, then tap send.')); return; }
      const type = (r.mime || 'audio/webm').split(';')[0];
      const ext = /mp4|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : 'webm';
      const blob = new Blob(r.chunks, { type });
      const d = new Date();
      const name = 'Voice note ' + String(d.getHours()).padStart(2, '0') + '.' + String(d.getMinutes()).padStart(2, '0') + '.' + ext;
      const src = fromFile(new File([blob], name, { type }));
      Object.assign(src, { voice: true, duration: secs, url: URL.createObjectURL(blob) });
      enqueue([src]);
      lastSender = null;
    };
    try { r.mr.stop(); } catch (_) { r.stream.getTracks().forEach(t => t.stop()); }
    setComposer();
    if (!anyBusy()) awake(false);
  }

  // ---------- walkie-talkie: beep and push-to-talk ----------
  // Beep plays an alert on the other devices. Push-to-talk sends your voice live over a separate audio link to
  // each person (the same technology browser video calls use). The microphone is only open while you talk.
  let actx = null, silentTrack = null, talk = null, lastChirp = 0;
  const talkReady = () => chatReady() && members().some(L => live(L) && L.proto >= 6);
  const otherName = L => nameOf(L);

  function audioCtx() {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
    return actx;
  }
  function unlockAudio() {
    const ac = audioCtx(); if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
    if (prefs.door && typeof loadClip === 'function' && !unlockAudio.doors) { unlockAudio.doors = true; loadClip('open'); loadClip('close'); }   // ready before anyone arrives
    for (const L of members()) if (L.audio && L.audio.srcObject && L.audio.paused) L.audio.play().then(() => { $('#soundon').hidden = true; }).catch(() => {});
  }
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);
  $('#soundon').addEventListener('click', () => { unlockAudio(); $('#soundon').hidden = true; });

  function tones(list) {   // [frequency Hz, start s, length s, volume]
    const ac = audioCtx(); if (!ac || ac.state !== 'running') return false;
    const t0 = ac.currentTime + 0.02;
    for (const [f, at, len, vol, type] of list) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'square'; o.frequency.setValueAtTime(f, t0 + at);
      g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(vol, t0 + at + 0.008);
      g.gain.setValueAtTime(vol, t0 + at + len - 0.015); g.gain.linearRampToValueAtTime(0, t0 + at + len);
      o.connect(g); g.connect(ac.destination); o.start(t0 + at); o.stop(t0 + at + len + 0.02);
    }
    return true;
  }
  // ---------- alert sounds, vibration and their settings ----------
  // Beep = "Whee, echo trail" (#46C); new message = "Bright bell" (#14); reaction = "Sparkle" (#6). Both are made here with Web Audio.
  // Phone speakers barely reproduce low pitches, so each sound carries brighter overtones (a copy an
  // octave or two up) that the speaker can play loudly. A limiter then lifts everything close to full volume.
  const BEEP_SOUND = { v: [
    { t: 0, d: .18, f: 500, f2: 1800, g: .5 }, { t: .18, d: .2, f: 1800, f2: 700, g: .5 },
    { t: 0, d: .18, f: 1000, f2: 3600, g: .12, w: 'triangle' }, { t: .18, d: .2, f: 3600, f2: 1400, g: .12, w: 'triangle' },
  ], fx: { reverb: [.22, 1.4], echo: [.16, .45, .34] } };
  const TEXT_SOUND = { v: [            // #14 "Bright bell"
    { t: 0, d: .7, f: 1760, g: .35 }, { t: 0, d: .6, f: 2217, g: .25 }, { t: 0, d: .5, f: 2637, g: .25 },
  ], fx: { echo: [.14, .35, .3] } };
  // Someone joins: a door opens. Someone leaves: it closes. (Pair #1 "Creaky door" on the door-sounds page.)
  const DOOR_OPEN = { v: [
    { t: 0, d: .05, noise: 1, g: .9, flt: ['bandpass', 3000, 0, 2] },
    { t: .06, d: .06, noise: 1, g: .8, flt: ['bandpass', 1800, 0, 2.5] },
    { t: .12, d: .65, f: 190, f2: 240, glide: .6, w: 'sawtooth', g: .9, vib: [13, 30], flt: ['bandpass', 900, 1400, 3], atk: .08 },
    { t: .12, d: .65, f: 380, f2: 470, glide: .6, w: 'sawtooth', g: .45, vib: [13, 60], flt: ['bandpass', 1800, 2600, 4], atk: .08 },
  ] };
  const DOOR_CLOSE = { v: [
    { t: 0, d: .25, noise: 1, g: .18, flt: ['bandpass', 700, 250, 1.2], atk: .12 },
    { t: .22, d: .3, f: 130, f2: 50, glide: .15, g: .7 },
    { t: .22, d: .25, f: 260, f2: 100, glide: .12, w: 'triangle', g: .35 },
    { t: .22, d: .12, noise: 1, g: .6, flt: ['lowpass', 600] },
    { t: .25, d: .05, noise: 1, g: .45, flt: ['bandpass', 2500, 0, 4] },
  ] };
  let lastDoor = 0;
  // Real recordings: a door opening when someone joins, a door shutting when someone leaves.
  const doorClips = {};
  function loadClip(name) {
    const ac = audioCtx(); if (!ac) return Promise.resolve(null);
    if (!doorClips[name]) doorClips[name] = fetch('sounds/door-' + name + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(b => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).catch(() => { delete doorClips[name]; return null; });
    return doorClips[name];
  }
  function playClip(name, gain, vol) {
    const ac = audioCtx(); if (!ac || ac.state !== 'running') return;
    if (vol == null) vol = 1;
    if (vol <= 0) return;
    loadClip(name).then(buf => {
      if (!buf || ac.state !== 'running') return;
      let into;
      if (vol >= 1) { if (!soundIn) soundIn = soundChain(ac); into = soundIn; }
      else { const out = ac.createGain(); out.gain.value = vol * vol; out.connect(ac.destination); into = soundChain(ac, out); }
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buf; g.gain.value = gain; src.connect(g); g.connect(into); src.start(ac.currentTime + .02);
    });
  }
  const DOOR_READY = true;
  function doorSound(open) {
    if (!DOOR_READY || !prefs.door) return;
    const now = Date.now(); if (now - lastDoor < 1200) return;   // several links forming at once: one door
    lastDoor = now; playClip(open ? 'open' : 'close', .8, vol(open ? 'join' : 'leave'));
  }
  const REACT_SOUND = { v: [           // #6 "Sparkle", for reactions
    { t: 0, d: .2, f: 2093, g: .4 }, { t: .06, d: .2, f: 2637, g: .4 }, { t: .12, d: .2, f: 3136, g: .4 }, { t: .18, d: .45, f: 4186, g: .4 },
  ], fx: { reverb: [.18, 1.0] } };
  let soundIn = null; const roomIRs = {};
  function soundChain(ac, dest) {    // sound -> limiter -> make-up gain -> (volume) -> speaker
    const input = ac.createGain(), comp = ac.createDynamicsCompressor(), makeup = ac.createGain();
    comp.threshold.value = -12; comp.knee.value = 0; comp.ratio.value = 20; comp.attack.value = .002; comp.release.value = .12;
    makeup.gain.value = 1.45;
    input.connect(comp); comp.connect(makeup); makeup.connect(dest || ac.destination);
    return input;
  }
  function renderSound(ac, def, dest, t0) {
    const bus = ac.createGain(); bus.connect(dest);
    if (def.fx && def.fx.reverb) {
      const [wet, sec] = def.fx.reverb, key = sec + '@' + ac.sampleRate;
      if (!roomIRs[key]) {
        const n = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(2, n, ac.sampleRate);
        for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
        roomIRs[key] = b;
      }
      const conv = ac.createConvolver(), wg = ac.createGain(); conv.buffer = roomIRs[key]; wg.gain.value = wet;
      bus.connect(conv); conv.connect(wg); wg.connect(dest);
    }
    if (def.fx && def.fx.echo) {
      const [time, fb, wet] = def.fx.echo;
      const dl = ac.createDelay(2), fg = ac.createGain(), wg = ac.createGain(), lp = ac.createBiquadFilter();
      dl.delayTime.value = time; fg.gain.value = fb; wg.gain.value = wet; lp.type = 'lowpass'; lp.frequency.value = 3500;
      bus.connect(dl); dl.connect(lp); lp.connect(fg); fg.connect(dl); lp.connect(wg); wg.connect(dest);
    }
    for (const v of def.v) {
      const t = t0 + (v.t || 0), g = ac.createGain(); let o;
      if (v.noise) { o = ac.createBufferSource(); o.buffer = noiseBuf(ac); }      // hiss, for clicks, thuds and air
      else {
        o = ac.createOscillator(); o.type = v.w || 'sine';
        if (v.path) {                  // a wandering pitch, like a squeaky hinge: [[seconds, Hz], ...]
          o.frequency.setValueAtTime(v.path[0][1], t);
          for (const [dt, f] of v.path.slice(1)) o.frequency.linearRampToValueAtTime(f, t + dt);
        } else {
          o.frequency.setValueAtTime(v.f, t);
          if (v.f2) o.frequency.exponentialRampToValueAtTime(v.f2, t + (v.glide || v.d));
        }
      }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v.g, t + (v.atk || .006)); g.gain.exponentialRampToValueAtTime(0.0001, t + v.d);
      let out = o;
      if (v.flt) {                     // [type, frequency, frequency to sweep to, Q]
        const [type, f, f2, q] = v.flt, bq = ac.createBiquadFilter(); bq.type = type; bq.frequency.setValueAtTime(f, t);
        if (f2) bq.frequency.exponentialRampToValueAtTime(f2, t + v.d); if (q) bq.Q.value = q;
        o.connect(bq); out = bq;
      }
      if (v.am) {                      // fast wobble in loudness: the stick-and-slip of a hinge
        const m = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
        m.gain.value = 1 - v.am[1] / 2; l.frequency.value = v.am[0]; lg.gain.value = v.am[1] / 2;
        l.connect(lg); lg.connect(m.gain); l.start(t); l.stop(t + v.d + .05); out.connect(m); out = m;
      }
      out.connect(g); g.connect(bus);
      if (v.vib && !v.noise) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = v.vib[0]; lg.gain.value = v.vib[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + v.d + .05); }
      o.start(t); o.stop(t + v.d + .05);
    }
  }
  let noiseB = null;
  function noiseBuf(ac) {
    if (!noiseB || noiseB.sampleRate !== ac.sampleRate) {
      noiseB = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseB;
  }
  // vol: 0..1 from the volume sliders in Settings (applied after the limiter, on a natural-feeling curve).
  function playSound(def, vol) {
    const ac = audioCtx(); if (!ac || ac.state !== 'running') return false;
    if (vol == null) vol = 1;
    if (vol <= 0) return true;
    let into;
    if (vol >= 1) { if (!soundIn) soundIn = soundChain(ac); into = soundIn; }
    else { const out = ac.createGain(); out.gain.value = vol * vol; out.connect(ac.destination); into = soundChain(ac, out); }
    renderSound(ac, def, into, ac.currentTime + .02);
    return true;
  }
  window.__cherAudio = { BEEP_SOUND, TEXT_SOUND, REACT_SOUND, DOOR_OPEN, DOOR_CLOSE, soundChain, renderSound };   // used by the loudness test
  // Volume for each sound, 0-100, set with the sliders in Settings.
  const VOL_KEY = 'cher-vol';
  const VOL = Object.assign({ join: 100, leave: 100, beep: 100, text: 100, react: 100, live: 100, ring: 100 }, (() => { try { return JSON.parse(localStorage.getItem(VOL_KEY) || '{}'); } catch (_) { return {}; } })());
  function vol(k) { const n = +VOL[k]; return isFinite(n) ? Math.max(0, Math.min(100, n)) / 100 : 1; }

  // ---------- live reactions: fire, freeze, storm, fireworks across the whole call screen ----------
  const lrnd = (a, b) => a + Math.random() * (b - a);
  const crackles = (n, t0, t1, f, g) => Array.from({ length: n }, () => ({ noise: true, t: lrnd(t0, t1), d: lrnd(0.012, 0.04), g: lrnd(g * 0.5, g), flt: ['highpass', f] }));
  const LIVE_SOUND = {
    fire: { v: [{ noise: true, t: 0, d: 3.8, g: 0.32, atk: 0.35, flt: ['lowpass', 520, 260] }, { noise: true, t: 0, d: 1.3, g: 0.42, atk: 0.18, flt: ['bandpass', 280, 1500, 1.2] }, ...crackles(26, 0.2, 3.7, 2400, 0.55)] },
    freeze: { v: [{ noise: true, t: 0, d: 3.4, g: 0.22, atk: 0.7, flt: ['bandpass', 1500, 3400, 6] },
      ...[2637, 3136, 3520, 4186, 3951].map((f, i) => ({ w: 'sine', f, t: 0.15 + i * 0.28, d: 1.1, g: 0.07 })), ...crackles(6, 0.2, 1.4, 4200, 0.45)], fx: { reverb: [0.45, 2.2] } },
    storm: { v: [{ noise: true, t: 0, d: 4.8, g: 0.17, atk: 0.5, flt: ['highpass', 2600] }, { noise: true, t: 0, d: 4.8, g: 0.13, atk: 0.7, flt: ['lowpass', 900] }] },
    fireworks: { v: [{ noise: true, t: 0, d: 0.8, g: 0.05, atk: 0.3, flt: ['lowpass', 600] }] },
    gold: { v: [{ noise: true, t: 0, d: 0.8, g: 0.05, atk: 0.3, flt: ['lowpass', 600] }] },
    neon: { v: [{ noise: true, t: 0, d: 0.8, g: 0.05, atk: 0.3, flt: ['lowpass', 600] }] },
    hail: { v: [{ noise: true, t: 0, d: 4.2, g: 0.12, atk: 0.4, flt: ['lowpass', 700] }, ...crackles(90, 0.1, 4, 2800, 0.42)] },
    balloons: { v: [0, 0.35, 0.7, 1.05].map((t, i) => ({ w: 'sine', f: [523, 659, 784, 1047][i], f2: [587, 740, 880, 1175][i], glide: 0.3, t, d: 0.5, g: 0.08 })), fx: { reverb: [0.3, 1.5] } },
    flowers: { v: [{ noise: true, t: 0, d: 4, g: 0.06, atk: 1, flt: ['bandpass', 800, 1400, 1] }, ...[784, 988, 1175, 1568, 1319].map((f, i) => ({ w: 'sine', f, t: 0.1 + i * 0.22, d: 1.4, g: 0.06 }))], fx: { reverb: [0.5, 2.2] } },
    feathers: { v: [{ noise: true, t: 0, d: 4.5, g: 0.09, atk: 1.2, flt: ['bandpass', 600, 1100, 0.8] }, ...[659, 880, 1047].map((f, i) => ({ w: 'sine', f, t: 0.3 + i * 0.6, d: 1.6, g: 0.045 }))], fx: { reverb: [0.6, 2.6] } },
    confetti: { v: [{ noise: true, t: 0.05, d: 2.2, g: 0.06, atk: 0.2, flt: ['bandpass', 3000, 5000, 1] }, ...crackles(30, 0.1, 2.2, 3500, 0.18)] },
    pop: { v: [{ noise: true, t: 0, d: 0.12, g: 0.7, atk: 0.002, flt: ['lowpass', 1800, 400] }, { w: 'sine', f: 180, f2: 60, glide: 0.1, d: 0.14, g: 0.5 }] },
    champagne: { v: [{ noise: true, t: 0.8, d: 4.2, g: 0.08, atk: 0.3, flt: ['highpass', 5000] }, ...crackles(40, 0.9, 4.6, 6000, 0.12)] },
    cork: { v: [{ w: 'sine', f: 650, f2: 140, glide: 0.1, d: 0.14, g: 0.55 }, { noise: true, t: 0, d: 0.08, g: 0.6, atk: 0.001, flt: ['lowpass', 2500] }, { noise: true, t: 0.05, d: 0.9, g: 0.25, atk: 0.02, flt: ['highpass', 3000] }] },
    egg: { v: [{ noise: true, t: 0, d: 0.36, g: 0.4, atk: 0.2, flt: ['bandpass', 500, 2200, 2] }] },
    splat: { v: [{ noise: true, t: 0, d: 0.28, g: 0.75, atk: 0.003, flt: ['lowpass', 900, 250] }, ...crackles(5, 0, 0.05, 2800, 0.5), { noise: true, t: 0.1, d: 0.5, g: 0.18, atk: 0.05, flt: ['lowpass', 600] }] },
    leaves: { v: [{ noise: true, t: 0, d: 5, g: 0.12, atk: 1, flt: ['bandpass', 500, 900, 0.7] }, ...crackles(45, 0.2, 5, 1500, 0.16)] },
    butterflies: { v: [523, 659, 784, 988, 1175, 988, 784].map((f, i) => ({ w: 'sine', f, t: 0.15 + i * 0.35, d: 1.2, g: 0.05 })), fx: { reverb: [0.5, 2.4] } },
    dragonflies: { v: [{ w: 'sawtooth', f: 110, t: 0, d: 4.8, g: 0.07, atk: 0.5, am: [38, 0.9], flt: ['lowpass', 700] }] },
    bees: { v: [{ w: 'sawtooth', f: 205, t: 0, d: 5, g: 0.07, atk: 0.5, vib: [6, 14], flt: ['lowpass', 1100] }, { w: 'sawtooth', f: 238, t: 0.2, d: 4.6, g: 0.035, atk: 0.6, vib: [5, 18], flt: ['lowpass', 1000] }] },
    bubbles: { v: [0.2, 0.7, 1.1, 1.7, 2.2, 2.9, 3.4].map((t, i) => ({ w: 'sine', f: 300 + (i % 3) * 90, f2: 700 + (i % 3) * 150, glide: 0.08, t, d: 0.14, g: 0.12 })) },
    bpop: { v: [{ w: 'sine', f: 900, f2: 1600, glide: 0.03, d: 0.05, g: 0.18 }, { noise: true, t: 0, d: 0.03, g: 0.15, flt: ['highpass', 3000] }] },
    tomatoes: { v: [0.12, 0.7, 1.25, 1.75, 2.2].map(t => ({ noise: true, t, d: 0.3, g: 0.12, atk: 0.2, flt: ['bandpass', 500, 1800, 2] })) },
    boo: { v: Array.from({ length: 12 }, (_, i) => ({ w: 'sawtooth', f: 120 + (i * 37) % 110, f2: 95 + (i * 29) % 80, glide: 2.6, t: (i % 6) * 0.12, d: 2.8 + (i % 3) * 0.4, g: 0.085, atk: 0.35, vib: [4 + (i % 3), 6], flt: ['bandpass', 420, 360, 2.5] })), fx: { reverb: [0.4, 2] } },
    zip: { v: [{ noise: true, t: 0, d: 0.2, g: 0.08, flt: ['lowpass', 500] }] },
    zipper: { v: [...Array.from({ length: 22 }, (_, i) => ({ noise: true, t: i * 0.036, d: 0.014, g: 0.95, flt: ['bandpass', 3200 + i * 60, 0, 4] })), { w: 'triangle', f: 520, f2: 760, glide: 0.8, t: 0, d: 0.8, g: 0.03 }] },
    heartbeat: { v: [300, 550, 1250, 1500, 2200, 2450, 3150, 3400, 4100, 4350].map((ms, i) => ({ w: 'sine', f: i % 2 ? 50 : 60, f2: 38, glide: 0.12, t: ms / 1000, d: 0.22, g: i % 2 ? 0.55 : 0.75, atk: 0.008 })) },
    roses: { v: [523, 659, 784, 1047, 1319, 1568].map((f, i) => ({ w: 'sine', f, t: 0.95 + i * 0.09, d: 1.6, g: 0.06 })), fx: { reverb: [0.5, 2.4] } },
    bloom: { v: [{ noise: true, t: 0, d: 0.6, g: 0.18, atk: 0.05, flt: ['bandpass', 600, 3000, 1] }] },
    cupid: { v: [{ noise: true, t: 0, d: 1.6, g: 0.05, atk: 0.3, am: [9, 0.9], flt: ['bandpass', 900, 0, 2] }] },
    twang: { v: [{ w: 'triangle', f: 196, f2: 180, glide: 0.4, t: 0, d: 0.45, g: 0.3, atk: 0.002 }, { noise: true, t: 0.02, d: 0.35, g: 0.12, flt: ['bandpass', 1200, 3500, 2] }] },
    ding: { v: [{ w: 'sine', f: 1319, t: 0, d: 1.2, g: 0.14 }, { w: 'sine', f: 1976, t: 0, d: 1, g: 0.08 }], fx: { reverb: [0.4, 1.8] } },
    crack: { v: [] },
    glass: { v: [{ noise: true, t: 0, d: 0.18, g: 0.7, atk: 0.001, flt: ['highpass', 2200] }, ...crackles(14, 0.02, 0.5, 4500, 0.4), ...[3520, 4186, 4699, 3951].map((f, i) => ({ w: 'sine', f, t: 0.05 + i * 0.07, d: 0.4, g: 0.04 }))] },
    brain: { v: [{ w: 'sine', f: 220, f2: 880, glide: 1.45, t: 0, d: 1.5, g: 0.12, atk: 0.1, vib: [6, 20] }] },
    check: { v: [] },
    stamp: { v: [{ w: 'sine', f: 140, f2: 45, glide: 0.18, t: 0, d: 0.3, g: 0.8, atk: 0.003 }, { noise: true, t: 0, d: 0.12, g: 0.5, atk: 0.002, flt: ['lowpass', 1200] }, { w: 'sine', f: 1047, t: 0.08, d: 0.7, g: 0.08 }, { w: 'sine', f: 1568, t: 0.16, d: 0.7, g: 0.07 }] },
    rain: { v: [{ noise: true, t: 0, d: 5, g: 0.14, atk: 0.6, flt: ['highpass', 2400] }, { noise: true, t: 0, d: 5, g: 0.1, atk: 0.7, flt: ['lowpass', 800] }, ...crackles(40, 0.3, 4.6, 5000, 0.1)] },
    asteroids: { v: [{ noise: true, t: 0, d: 4.6, g: 0.18, atk: 0.4, flt: ['lowpass', 160] }] },
    whoosh: { v: [{ noise: true, t: 0, d: 0.7, g: 0.25, atk: 0.1, flt: ['bandpass', 2400, 300, 2] }] },
    thud: { v: [{ noise: true, t: 0, d: 0.5, g: 0.6, atk: 0.003, flt: ['lowpass', 400, 80] }] },
    tears: { v: [659, 587, 523, 494, 440].map((f, i) => ({ w: 'sine', f, t: 0.2 + i * 0.55, d: 1, g: 0.07, vib: [5, 4] })), fx: { reverb: [0.5, 2.4] } },
    drip: { v: [{ w: 'sine', f: 1400, f2: 700, glide: 0.06, t: 0, d: 0.12, g: 0.08 }] },
    moneygun: { v: [] },
    brrt: { v: Array.from({ length: 4 }, (_, i) => ({ noise: true, t: i * 0.04, d: 0.035, g: 0.75, flt: ['bandpass', 1800, 0, 1.5] })) },
    money: { v: [{ noise: true, t: 0, d: 4.5, g: 0.06, atk: 0.8, flt: ['bandpass', 3000, 5000, 1] }] },
    kaching: { v: [{ noise: true, t: 0, d: 0.08, g: 0.4, flt: ['highpass', 3000] }, { w: 'sine', f: 2093, t: 0.05, d: 1.1, g: 0.13 }, { w: 'sine', f: 2637, t: 0.05, d: 1, g: 0.1 }, { w: 'triangle', f: 1047, t: 0.05, d: 0.5, g: 0.05 }], fx: { reverb: [0.3, 1.4] } },
    // v55
    micdrop: { v: [{ noise: true, t: 0, d: 0.5, g: 0.06, atk: 0.3, flt: ['bandpass', 2000, 600, 2] }] },
    tap: { v: [{ noise: true, t: 0, d: 0.06, g: 0.5, atk: 0.001, flt: ['bandpass', 1800, 0, 2] }, { w: 'sine', f: 600, f2: 300, glide: 0.05, d: 0.08, g: 0.2 }] },
    facepalm: { v: [] },
    slap: { v: [{ noise: true, t: 0, d: 0.16, g: 0.9, atk: 0.001, flt: ['highpass', 900] }, { noise: true, t: 0, d: 0.12, g: 0.6, atk: 0.001, flt: ['lowpass', 500] }, { w: 'sine', f: 160, f2: 70, glide: 0.1, d: 0.15, g: 0.4 }], fx: { reverb: [0.25, 1] } },
    cringe: { v: [{ w: 'sawtooth', path: [[0, 900], [0.25, 1500], [0.6, 1300], [1.1, 1700]], t: 0, d: 1.2, g: 0.05, atk: 0.05, vib: [14, 40], flt: ['bandpass', 1500, 0, 3] }] },
    lol: { v: Array.from({ length: 14 }, (_, i) => ({ w: 'sawtooth', f: 330 - i * 9 + (i % 2) * 20, f2: 250 - i * 8, glide: 0.12, t: 0.1 + i * 0.2 + (i > 6 ? 0.25 : 0), d: 0.15, g: 0.14, atk: 0.01, flt: ['bandpass', 1000, 800, 3] })), fx: { reverb: [0.25, 1.2] } },
    jawdrop: { v: [{ w: 'sine', f: 400, f2: 1300, glide: 0.18, t: 0, d: 0.25, g: 0.12 }] },
    slidedown: { v: [{ w: 'sine', path: [[0, 1700], [0.75, 260]], t: 0, d: 0.8, g: 0.16, vib: [7, 15] }] },
    spittake: { v: [] },
    pfft: { v: [{ noise: true, t: 0, d: 0.45, g: 0.6, atk: 0.01, flt: ['bandpass', 2400, 1200, 1.2] }, ...crackles(18, 0.2, 0.7, 3500, 0.25)] },
    sus: { v: [196, 185, 147].map((f, i) => ({ w: 'triangle', f, t: i * 0.45 + (i === 2 ? 0.2 : 0), d: i === 2 ? 1.6 : 0.35, g: i === 2 ? 0.4 : 0.3 })).concat([{ w: 'sine', f: 73, t: 1.1, d: 1.6, g: 0.3 }]), fx: { reverb: [0.4, 2] } },
    crown: { v: [392, 523, 659, 784].map((f, i) => ({ w: 'sawtooth', f, t: 0.45 + i * 0.03, d: 2.6, g: 0.045, atk: 0.35, vib: [5, 4], flt: ['bandpass', 900, 0, 1.5] })), fx: { reverb: [0.6, 3] } },
    trophy: { v: [{ noise: true, t: 0.2, d: 3.6, g: 0.22, atk: 0.4, am: [7, 0.5], flt: ['bandpass', 1300, 1600, 0.8] }, ...crackles(80, 0.3, 3.4, 2500, 0.2), ...[523, 659, 784, 1047].map((f, i) => ({ w: 'triangle', f, t: 0.1 + i * 0.12, d: 0.5, g: 0.1 }))] },
    airhorn: { v: [[0.25, 0.36], [0.75, 0.36], [1.25, 1.45]].flatMap(([t, d]) => [460, 466, 554].map(f => ({ w: 'sawtooth', f, f2: f * 0.97, glide: d, t, d, g: 0.1, atk: 0.02, flt: ['lowpass', 2600] }))) },
    spotlight: { v: [{ w: 'sawtooth', f: 60, t: 0.1, d: 4, g: 0.025, atk: 0.3, flt: ['lowpass', 300] }] },
    clunk: { v: [{ noise: true, t: 0, d: 0.15, g: 0.8, atk: 0.001, flt: ['lowpass', 700, 200] }, { w: 'square', f: 90, f2: 50, glide: 0.08, d: 0.12, g: 0.15 }], fx: { reverb: [0.4, 1.6] } },
    rocket: { v: [{ noise: true, t: 0, d: 0.6, g: 0.1, atk: 0.3, flt: ['lowpass', 400] }] },
    liftoff: { v: [{ noise: true, t: 0, d: 3.2, g: 0.5, atk: 0.15, flt: ['lowpass', 260, 900] }, { noise: true, t: 0.1, d: 3, g: 0.18, atk: 0.4, flt: ['bandpass', 1200, 3000, 1] }] },
    disco: { v: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap(b => [{ w: 'sine', f: 140, f2: 45, glide: 0.12, t: 0.6 + b * 0.5, d: 0.2, g: 0.55, atk: 0.003 }, { noise: true, t: 0.85 + b * 0.5, d: 0.05, g: 0.25, flt: ['highpass', 7000] }, { w: 'sawtooth', f: b % 2 ? 110 : 55, t: 0.6 + b * 0.5, d: 0.22, g: 0.1, flt: ['lowpass', 500] }]) },
    pie: { v: [] },
    poof: { v: [{ noise: true, t: 0, d: 0.35, g: 0.45, atk: 0.005, flt: ['lowpass', 1400, 300] }, ...crackles(8, 0, 0.2, 5000, 0.15)] },
    snowball: { v: [] },
    splash: { v: [{ noise: true, t: 0, d: 0.5, g: 0.7, atk: 0.003, flt: ['bandpass', 1400, 500, 0.8] }, ...crackles(20, 0.05, 0.8, 3000, 0.3), { w: 'sine', f: 300, f2: 900, glide: 0.06, t: 0.02, d: 0.08, g: 0.15 }] },
    waterballoon: { v: [] },
    plane: { v: [{ noise: true, t: 0, d: 0.9, g: 0.12, atk: 0.3, flt: ['bandpass', 1200, 2500, 2] }] },
    chicken: { v: [] },
    squawk: { v: [{ w: 'sawtooth', path: [[0, 900], [0.06, 1500], [0.25, 1150], [0.35, 700]], t: 0, d: 0.38, g: 0.13, atk: 0.01, vib: [32, 60], flt: ['bandpass', 1400, 0, 2] }] },
    squeak: { v: [{ w: 'sawtooth', path: [[0, 1200], [0.05, 1700], [0.18, 1300]], t: 0, d: 0.2, g: 0.11, vib: [40, 50], flt: ['bandpass', 1600, 0, 2] }] },
    tumbleweed: { v: [{ noise: true, t: 0, d: 4.4, g: 0.16, atk: 0.8, am: [0.6, 0.6], flt: ['bandpass', 500, 900, 2] }, { w: 'sine', path: [[0, 880], [0.4, 860], [1.2, 700]], t: 1.2, d: 1.3, g: 0.03, vib: [5, 6] }], fx: { reverb: [0.5, 2.5] } },
    crickets: { v: Array.from({ length: 12 }, (_, i) => ({ w: 'sine', f: 4300 + (i % 3) * 200, t: 0.3 + i * 0.35 + (i % 2) * 0.05, d: 0.16, g: 0.05, am: [32, 1] })) },
    slowclap: { v: [500, 1350, 2200, 3050, 3900].flatMap(ms => [{ noise: true, t: ms / 1000, d: 0.09, g: 0.85, atk: 0.001, flt: ['bandpass', 1300, 0, 1.2] }, { noise: true, t: ms / 1000, d: 0.05, g: 0.4, atk: 0.001, flt: ['highpass', 3000] }]), fx: { reverb: [0.45, 2.4] } },
    rainbow: { v: [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568].map((f, i) => ({ w: 'triangle', f, t: 0.1 + i * 0.13, d: 1.2, g: 0.06 })), fx: { reverb: [0.5, 2.4] } },
    sunshine: { v: [262, 330, 392, 523].map((f, i) => ({ w: 'sine', f, t: i * 0.08, d: 3.6, g: 0.07, atk: 0.9 })), fx: { reverb: [0.5, 2.6] } },
    tornado: { v: [{ noise: true, t: 0, d: 4.2, g: 0.3, atk: 0.6, am: [3, 0.6], flt: ['lowpass', 350, 700] }, { noise: true, t: 0.2, d: 3.8, g: 0.12, atk: 0.8, flt: ['bandpass', 900, 1600, 3] }] },
    lightning: { v: [] },
    sizzle: { v: [{ noise: true, t: 0, d: 2.4, g: 0.12, atk: 0.05, flt: ['highpass', 4000] }, ...crackles(40, 0, 2.2, 3000, 0.3)] },
    fog: { v: [{ noise: true, t: 0, d: 4.6, g: 0.1, atk: 1.2, flt: ['lowpass', 400] }, { w: 'sine', f: 110, t: 0, d: 4, g: 0.05, atk: 1.5 }] },
    wipe: { v: [{ noise: true, t: 0, d: 0.9, g: 0.25, atk: 0.1, flt: ['bandpass', 1800, 4000, 1.5] }] },
    shootingstars: { v: [{ w: 'sine', f: 196, t: 0, d: 4.4, g: 0.04, atk: 1 }], fx: { reverb: [0.6, 3] } },
    chime: { v: [{ w: 'sine', f: 1568, t: 0, d: 1, g: 0.08 }, { w: 'sine', f: 2349, t: 0.06, d: 0.9, g: 0.05 }, { w: 'sine', f: 3136, t: 0.12, d: 0.8, g: 0.03 }], fx: { reverb: [0.6, 2.6] } },
    kiss: { v: [] },
    mwah: { v: [{ noise: true, t: 0, d: 0.07, g: 0.35, atk: 0.003, flt: ['bandpass', 2500, 0, 3] }, { w: 'sine', f: 520, f2: 820, glide: 0.08, t: 0.03, d: 0.12, g: 0.2 }] },
    letter: { v: [...crackles(14, 0.5, 1.3, 2500, 0.18)] },
    hug: { v: [262, 330, 392].map((f, i) => ({ w: 'sine', f, t: 0.3 + i * 0.1, d: 2.6, g: 0.07, atk: 0.5 })), fx: { reverb: [0.5, 2.4] } },
    squeeze: { v: [{ w: 'sine', path: [[0, 700], [0.15, 1100], [0.3, 900]], t: 0, d: 0.32, g: 0.08, vib: [20, 30] }] },
    candy: { v: [] },
    crinkle: { v: [...crackles(70, 0, 3.5, 3500, 0.22), ...[1319, 1568, 2093].map((f, i) => ({ w: 'sine', f, t: 0.2 + i * 0.25, d: 0.6, g: 0.04 }))] },
    cake: { v: [[392, 0.75], [392, 0.25], [440, 1], [392, 1], [523, 1], [494, 2]].reduce((o, [f, b], i, arr) => { const t = 0.5 + arr.slice(0, i).reduce((s, x) => s + x[1], 0) * 0.3; o.push({ w: 'triangle', f, t, d: b * 0.3 + 0.1, g: 0.14 }); return o; }, []), fx: { reverb: [0.35, 1.8] } },
    blow: { v: [{ noise: true, t: 0, d: 0.6, g: 0.4, atk: 0.05, flt: ['bandpass', 900, 500, 0.8] }] },
    pinata: { v: [] },
    whack: { v: [{ noise: true, t: 0, d: 0.15, g: 0.85, atk: 0.001, flt: ['lowpass', 1200, 300] }, { w: 'sine', f: 200, f2: 90, glide: 0.1, d: 0.14, g: 0.35 }] },
    poppers: { v: [...crackles(40, 0.25, 2.2, 3500, 0.15)] },
    pizza: { v: [523, 659, 784, 659, 523, 587, 698, 880].map((f, i) => ({ w: 'triangle', f, t: 0.1 + i * 0.22, d: 0.2, g: 0.08 })), fx: { reverb: [0.3, 1.4] } },
    angry: { v: [{ w: 'sawtooth', f: 82, f2: 70, glide: 3.8, t: 0, d: 4, g: 0.12, atk: 0.2, am: [24, 0.7], flt: ['lowpass', 500] }] },
    stomp: { v: [{ w: 'sine', f: 110, f2: 40, glide: 0.15, d: 0.22, g: 0.6, atk: 0.003 }, { noise: true, t: 0, d: 0.1, g: 0.3, flt: ['lowpass', 600] }] },
    eye: { v: [{ w: 'sine', f: 110, t: 0, d: 4, g: 0.08, atk: 0.8, vib: [0.5, 3] }, { w: 'sine', f: 116.5, t: 0, d: 4, g: 0.06, atk: 0.8 }, { noise: true, t: 0, d: 1, g: 0.12, atk: 0.4, flt: ['bandpass', 600, 1800, 2] }], fx: { reverb: [0.6, 3] } },
    waiting: { v: [] },
    tick: { v: [{ noise: true, t: 0, d: 0.035, g: 0.7, atk: 0.001, flt: ['bandpass', 3200, 0, 4] }, { w: 'sine', f: 2100, t: 0, d: 0.05, g: 0.08 }], fx: { reverb: [0.35, 1.4] } },
    tock: { v: [{ noise: true, t: 0, d: 0.045, g: 0.7, atk: 0.001, flt: ['bandpass', 1500, 0, 4] }, { w: 'sine', f: 1150, t: 0, d: 0.06, g: 0.08 }], fx: { reverb: [0.35, 1.4] } },
    blink: { v: [{ w: 'sine', f: 900, f2: 500, glide: 0.06, d: 0.08, g: 0.06 }] },
    popcorn: { v: [{ noise: true, t: 0, d: 5, g: 0.05, atk: 1, flt: ['lowpass', 600] }] },
    popk: { v: [{ noise: true, t: 0, d: 0.04, g: 0.55, atk: 0.001, flt: ['bandpass', 1600 + Math.random() * 1600, 0, 1.5] }] },
    stop: { v: [{ w: 'triangle', f: 330, t: 0, d: 0.22, g: 0.32 }, { w: 'triangle', f: 247, t: 0.27, d: 0.4, g: 0.32 }] },
    slow: { v: [{ w: 'triangle', f: 440, t: 0, d: 0.3, g: 0.25 }, { w: 'triangle', f: 370, t: 0.32, d: 0.45, g: 0.25 }] },
    red: { v: [{ w: 'sine', f: 196, t: 0, d: 0.5, g: 0.4 }, { w: 'triangle', f: 392, t: 0, d: 0.35, g: 0.12 }] },
    yellow: { v: [{ w: 'sine', f: 392, t: 0, d: 0.25, g: 0.3 }, { w: 'sine', f: 392, t: 0.32, d: 0.25, g: 0.3 }] },
    green: { v: [523, 659, 784].map((f, i) => ({ w: 'sine', f, t: i * 0.12, d: 0.45, g: 0.18 })) },
    thunder: { v: [{ noise: true, t: 0, d: 0.35, g: 0.8, atk: 0.004, flt: ['lowpass', 3200, 600] }, { noise: true, t: 0.05, d: 2.8, g: 0.95, atk: 0.08, flt: ['lowpass', 230, 90] }, { noise: true, t: 0.3, d: 2.1, g: 0.5, atk: 0.2, flt: ['lowpass', 120] }], fx: { reverb: [0.5, 2.5] } },
    launch: { v: [{ w: 'sine', f: 900, f2: 2300, glide: 0.55, d: 0.6, g: 0.05 }, { noise: true, t: 0, d: 0.5, g: 0.1, flt: ['bandpass', 2000, 4200, 3] }] },
    bang: { v: [{ noise: true, t: 0, d: 0.7, g: 0.9, atk: 0.003, flt: ['lowpass', 1300, 180] }, ...crackles(12, 0.25, 1.2, 3600, 0.3)], fx: { reverb: [0.35, 1.8] } }
  };
  if (window.__cherAudio) window.__cherAudio.LIVE_SOUND = LIVE_SOUND;   // used by the loudness test
  const LIVE = window.TelegrfLive || null;
  const LIVE_EMOJI = { '🔥': 'fire', '🧊': 'freeze', '❄️': 'freeze', '❄': 'freeze', '⛈️': 'storm', '⛈': 'storm', '🌩️': 'storm', '🎆': 'fireworks', '🎇': 'gold',
    '🌨️': 'hail', '🌨': 'hail', '🎈': 'balloons', '🌸': 'flowers', '🪶': 'feathers', '🛑': 'stop', '🚦': 'red',
    '🎊': 'confetti', '🎉': 'confetti', '🍾': 'champagne', '🥚': 'egg', '🍂': 'leaves', '🍁': 'leaves', '🦋': 'butterflies', '🐝': 'bees', '🫧': 'bubbles',
    '🍅': 'tomatoes', '👎': 'boo', '🤐': 'zip', '💓': 'heartbeat', '🌹': 'roses', '💘': 'cupid', '🤯': 'brain', '✅': 'check', '🌧️': 'rain', '🌧': 'rain', '☄️': 'asteroids', '☄': 'asteroids', '😢': 'tears', '💸': 'moneygun', '💵': 'money',
    '🎤': 'micdrop', '🤦': 'facepalm', '😬': 'cringe', '😂': 'lol', '🤣': 'lol', '😮': 'jawdrop', '💦': 'spittake', '👑': 'crown', '🏆': 'trophy', '📯': 'airhorn', '🚀': 'rocket', '🪩': 'disco',
    '🥧': 'pie', '🐔': 'chicken', '🦗': 'crickets', '👏': 'slowclap', '🌈': 'rainbow', '☀️': 'sunshine', '🌪️': 'tornado', '⚡': 'lightning', '🌫️': 'fog', '🌠': 'shootingstars',
    '💋': 'kiss', '💌': 'letter', '🧸': 'hug', '🍬': 'candy', '🎂': 'cake', '🪅': 'pinata', '🍕': 'pizza', '😡': 'angry', '👁️': 'eye', '🍿': 'popcorn', '🕰️': 'waiting', '🕰': 'waiting', '⏳': 'waiting', '⌛': 'waiting' };
  // Words on the signs, in this person's language.
  if (LIVE) Object.assign(LIVE.text, { micdrop: T('MIC DROP'), ha: T('HA'), haha: T('HAHA'), sus: T('SUS'), blow: T('Tap to blow out the candles'), popcorn: T('POPCORN'), waiting: T('Waiting'), boo: T('BOO'), stop: T('STOP'), slow1: T('SLOW'), slow2: T('DOWN'), red: T('Stop'), yellow: T('Slow down'), green: T('Go ahead') });
  if (LIVE) LIVE.onEvent(e => { const k = e === 'crack' ? 'glass' : e; if (LIVE_SOUND[k] && LIVE_SOUND[k].v.length) playSound(LIVE_SOUND[k], vol('live')); });
  const liveLabel = k => (LIVE.KINDS[k].emoji ? LIVE.KINDS[k].emoji + ' ' : '') + T(LIVE.KINDS[k].name);
  function playLive(kind) { if (!LIVE || !LIVE.play(kind)) return; const s = LIVE_SOUND[kind]; if (s && s.v.length) playSound(s, vol('live')); }
  let liveSentAt = 0;
  // quiet: it came with a message bubble, so no extra line in the chat
  function sendLive(kind, quiet) {
    if (!LIVE || !LIVE.KINDS[kind] || !chatReady()) return false;
    const now = Date.now(); if (now - liveSentAt < 700) return false; liveSentAt = now;
    unlockAudio(); sendAll({ t: 'lfx', k: kind, q: quiet ? 1 : undefined }, 16); playLive(kind);
    if (!quiet) sysLine(T('You sent {0}', liveLabel(kind)), true);
    return true;
  }
  function gotLive(L, m) {
    const k = String(m.k || ''); if (!LIVE || !LIVE.KINDS[k] || !L.member) return;
    const now = Date.now(); if (now - (L.lfxAt || 0) < 500) return; L.lfxAt = now;   // no flooding
    playLive(k); if (!m.q) sysLine(T('{0} sent {1}', nameOf(L), liveLabel(k)), true);
  }
  const PREFS_KEY = 'cher-alerts';
  const prefs = Object.assign({ beep: true, text: true, vibrate: true, translate: true, door: true }, (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch (_) { return {}; } })());
  const CAN_VIBRATE = NATIVE || typeof navigator.vibrate === 'function';
  function buzz(pattern) {
    if (!prefs.vibrate || !CAN_VIBRATE) return;
    if (NATIVE) { nat('vibrate', { pattern: [].concat(pattern) }).catch(() => {}); return; }
    try { navigator.vibrate(pattern); } catch (_) {}
  }
  let lastTextAlert = 0;
  function messageAlert() {
    openChat(10000);
    const now = Date.now(); if (now - lastTextAlert < 1200) return;   // a burst of messages makes one sound
    lastTextAlert = now;
    if (prefs.text) playSound(TEXT_SOUND, vol('text'));
    buzz(40);
  }
  let lastReactAlert = 0;
  function reactAlert() {
    const now = Date.now(); if (now - lastReactAlert < 800) return;
    lastReactAlert = now;
    if (prefs.text) playSound(REACT_SOUND, vol('react'));
    buzz(30);
  }

  // ---------- who said what: a small photo beside the last message of each run ----------
  function fillMsgAvatar(av, L) {
    av.textContent = ''; delete av.dataset.i; av.className = 'mav c' + (L.color || 0);
    if (L.photo) { const im = document.createElement('img'); im.src = L.photo; im.alt = ''; av.append(im); }
    else av.dataset.i = initialsOf(L.user) || '\u2022';   // drawn by CSS so it isn't part of the message text
    av._src = L.photo + '|' + L.user;
  }
  function markRuns(refresh) {
    const items = [...msgs.children];
    items.forEach((li, i) => {
      if (!li.classList.contains('msg') || !li.classList.contains('them') || !li.dataset.from) return;
      let j = i + 1; while (j < items.length && items[j].classList.contains('msg-meta')) j++;
      const next = items[j];
      const tail = !(next && next.classList.contains('them') && next.dataset.from === li.dataset.from);
      li.classList.toggle('tail', tail);
      let av = li.querySelector(':scope > .mav');
      // Every message keeps its little picture; the normal view only shows it on the last of a run.
      const L = links.get(li.dataset.from);
      if (!av) { av = document.createElement('span'); av.setAttribute('aria-hidden', 'true'); li.append(av); if (L) fillMsgAvatar(av, L); else av.className = 'mav'; }
      else if (L && (refresh || av._src !== L.photo + '|' + L.user)) fillMsgAvatar(av, L);
    });
  }
  new MutationObserver(() => markRuns(false)).observe(msgs, { childList: true });

  // ---------- reactions and replies ----------
  // Press and hold a message, photo or voice note (or double-tap for a quick heart). Reactions go to everyone
  // in the call like a message and disappear with the chat.
  const REACTS = ['\u2764\uFE0F', '\uD83D\uDC4D', '\uD83D\uDE02', '\uD83D\uDE2E', '\uD83D\uDE22', '\uD83D\uDE4F'];
  const reactions = new Map();         // message key -> Map(person id -> emoji)
  let msgEdit = null;   // the bubble being edited
  let replyTo = null, menuLi = null, pressTimer = null, pressAt = null, swallowClick = false, lastTap = { li: null, at: 0 };
  const liByKey = k => [...msgs.querySelectorAll('li.msg[data-key]')].find(li => li.dataset.key === k) || null;
  const authorOf = k => { const id = k.slice(0, k.lastIndexOf('/')); if (peer && id === peer.id) return 'You'; const L = links.get(id); return L ? nameOf(L) : ''; };
  function snippetOf(li) {
    if (li.classList.contains('photo')) return '\uD83D\uDCF7 Photo';
    if (li.classList.contains('voice')) return '\uD83C\uDFA4 Voice note';
    return ((li._tr || (li._body ? li._body.textContent : li.textContent)) || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  }
  function quoteEl(re) {
    const q = document.createElement('span'); q.className = 'quote'; q.setAttribute('role', 'button'); q.tabIndex = 0;
    const n = document.createElement('b'); n.textContent = authorOf(re.k) || re.n || T('Message');
    const t = document.createElement('span'); t.textContent = re.s || '';
    q.append(n, t);
    q.addEventListener('click', e => {
      e.stopPropagation();
      const li = liByKey(re.k); if (!li) { note(T('That message is no longer in the chat.')); return; }
      openChat(12000);
      const r = li.getBoundingClientRect(), m = msgs.getBoundingClientRect();
      msgs.scrollTo({ top: msgs.scrollTop + r.top - m.top - (m.height - r.height) / 2, behavior: 'smooth' });
      li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash');
    });
    return q;
  }
  function setReplyTo(li) {
    const bar = $('#replybar');
    if (msgEdit) { msgEdit = null; box.value = ''; grow(); setComposerMode(); }
    if (!li) { replyTo = null; if (bar) bar.hidden = true; return; }
    const k = li.dataset.key, who = authorOf(k);
    replyTo = { k, n: who === 'You' ? (myName || 'Someone') : who, s: snippetOf(li) };
    $('#replywho').textContent = who === 'You' ? T('Replying to yourself') : T('Replying to {0}', who || T('Message'));
    $('#replytext').textContent = replyTo.s;
    bar.hidden = false; openChat(); box.focus();
  }
  $('#replyclose').addEventListener('click', () => setReplyTo(null));

  // ----- editing and deleting your own messages (for everyone in the call) -----
  const EDIT_PROTO = 17;
  function startEdit(li) {
    setReplyTo(null);
    msgEdit = li;
    $('#replywho').textContent = T('Editing message'); $('#replytext').textContent = snippetOf(li);
    $('#replybar').hidden = false;
    box.value = li._text != null ? li._text : (li._body ? li._body.textContent : ''); grow(); setComposerMode(); openChat(); box.focus();
    try { box.setSelectionRange(box.value.length, box.value.length); } catch (_) {}
  }
  function markEdited(li) {
    if (li.querySelector(':scope > .edited')) return;
    const s = document.createElement('span'); s.className = 'edited'; s.textContent = T('edited');
    const r = li.querySelector(':scope > .reacts'); if (r) li.insertBefore(s, r); else li.append(s);
  }
  function setBubbleText(li, text) {
    li._text = text; li._orig = null; li._tr = null; li.classList.remove('tr', 'orig');
    li._body.textContent = ''; linkify(li._body, text);
  }
  function finishEdit() {
    const li = msgEdit; msgEdit = null; $('#replybar').hidden = true;
    const text = box.value.replace(/^\s+|\s+$/g, '').slice(0, 5000);
    box.value = ''; grow(); setComposerMode();
    if (!li || !li.isConnected || !text) return;
    if (text === (li._text != null ? li._text : li._body.textContent)) return;
    const k = li.dataset.key, id = k.slice(k.lastIndexOf('/') + 1);
    setBubbleText(li, text); markEdited(li);
    const p = pending.get(id); if (p) p.text = text;     // a resend after reconnecting carries the new words
    sendAll({ t: 'edit', k, text, lang: writeLang() }, EDIT_PROTO);
  }
  function deleteMine(li) {
    const k = li.dataset.key; if (!k) return;
    if (msgEdit === li) setReplyTo(null);
    const id = k.slice(k.lastIndexOf('/') + 1); pending.delete(id);
    showDeleted(li, T('You deleted this message'));
    sendAll({ t: 'del', k }, EDIT_PROTO);
  }
  function showDeleted(li, words) {
    li.classList.add('deleted'); li.classList.remove('photo', 'voice', 'tr', 'orig', 'has-reacts');
    li.textContent = ''; li._body = null; li._text = null; li._orig = null; li._tr = null;
    const s = document.createElement('span'); s.className = 'body'; s.textContent = words; li.append(s);
    reactions.delete(li.dataset.key);
  }
  // Only the person who wrote a message can change it: its key starts with their own id.
  const ownKey = (L, k) => typeof k === 'string' && k.length <= 120 && k.startsWith(L.id + '/');
  const lateEdits = new Map();   // an edit that arrived before its message (after a reconnect)
  function gotEdit(L, m) {
    if (!ownKey(L, m.k) || typeof m.text !== 'string' || !m.text.trim()) return;
    hideTyping();
    const li = liByKey(m.k), text = m.text.slice(0, 5000);
    if (!li) { lateEdits.set(m.k, m); return; }
    if (li.classList.contains('deleted') || !li._body) return;
    setBubbleText(li, text); markEdited(li);
    translateBubble(li, text, typeof m.lang === 'string' ? m.lang : L.lang);
  }
  function gotDelete(L, m) {
    if (!ownKey(L, m.k)) return;
    hideTyping();
    const li = liByKey(m.k);
    if (!li) { lateEdits.set(m.k, { del: 1 }); return; }
    showDeleted(li, T('{0} deleted this message', nameOf(L)));
  }

  function setReaction(k, who, e) {
    let m = reactions.get(k); if (!m) { m = new Map(); reactions.set(k, m); }
    if (e) m.set(who, e); else m.delete(who);
    renderReactions(k);
  }
  function renderReactions(k) {
    const li = liByKey(k); if (!li) return;
    const old = li.querySelector(':scope > .reacts'); if (old) old.remove();
    const m = reactions.get(k);
    li.classList.toggle('has-reacts', !!(m && m.size));
    if (!m || !m.size) return;
    const counts = new Map(); for (const e of m.values()) counts.set(e, (counts.get(e) || 0) + 1);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'reacts' + (m.has(peer.id) ? ' mine' : '');
    b.textContent = REACTS.filter(e => counts.has(e)).map(e => e + (counts.get(e) > 1 ? ' ' + counts.get(e) : '')).join(' ');
    const who = [...m].map(([id, e]) => (id === peer.id ? T('You') : links.get(id) ? nameOf(links.get(id)) : T('Someone')) + ' ' + e).join(' \u00B7 ');
    b.setAttribute('aria-label', T('Reactions: {0}', who));
    b.addEventListener('click', e => { e.stopPropagation(); note(who); });
    li.append(b);
    if (msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 60) scrollChat();
  }
  function react(li, e) {
    const k = li && li.dataset.key; if (!k || !peer) return;
    const cur = reactions.get(k) && reactions.get(k).get(peer.id);
    const next = cur === e ? '' : e;
    setReaction(k, peer.id, next);
    sendAll({ t: 'react', k, e: next }, 12);
  }
  function quickHeart(li) {
    if (!flags.reactions) return;
    const k = li.dataset.key; if (!k) return;
    const cur = reactions.get(k) && reactions.get(k).get(peer.id);
    if (cur !== REACTS[0]) react(li, REACTS[0]);      // a double tap always means "love it"; it never takes it back
    li.classList.remove('pop'); void li.offsetWidth; li.classList.add('pop');
  }
  function gotReaction(L, m) {
    if (typeof m.k !== 'string' || m.k.length > 120) return;
    const e = m.e === '' ? '' : REACTS.includes(m.e) ? m.e : null; if (e === null) return;
    setReaction(m.k, L.id, e);
    if (e) { reactAlert(); const li = liByKey(m.k); if (li) { li.classList.remove('pop'); void li.offsetWidth; li.classList.add('pop'); } }
  }

  const menu = document.createElement('div'); menu.className = 'reactmenu'; menu.id = 'reactmenu'; menu.hidden = true; menu.setAttribute('role', 'menu');
  document.body.append(menu);
  function openReactMenu(li) {
    if (!li.dataset.key || !chatReady()) return;
    closeReactMenu(); menuLi = li; li.classList.add('picked');
    menu.textContent = '';
    const row = document.createElement('div'); row.className = 'emojis'; row.hidden = !flags.reactions;
    const mine = reactions.get(li.dataset.key) && reactions.get(li.dataset.key).get(peer.id);
    for (const e of REACTS) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = e; b.setAttribute('aria-label', 'React ' + e);
      if (e === mine) b.className = 'on';
      b.addEventListener('click', ev => { ev.stopPropagation(); react(li, e); closeReactMenu(); });
      row.append(b);
    }
    menu.append(row);
    const acts = document.createElement('div'); acts.className = 'mactions';
    const add = (label, fn, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', ev => { ev.stopPropagation(); closeReactMenu(); fn(); }); acts.append(b); };
    add(T('Reply'), () => setReplyTo(li));
    if (li._body) add(T('Copy'), () => { const t = li.classList.contains('orig') ? li._orig : (li._tr || li._body.textContent); if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => note(T('Copied.')), () => {}); });
    if (li._orig) add(T('Show original'), () => peekOriginal(li));
    if (li.classList.contains('me') && !li.classList.contains('deleted') && li.dataset.key && li.dataset.key.startsWith(peer.id + '/')) {
      if (li._body && !li.classList.contains('photo') && !li.classList.contains('voice')) add(T('Edit'), () => startEdit(li));
      add(T('Delete'), () => deleteMine(li), 'danger');
    }
    menu.append(acts);
    menu.hidden = false;
    const r = li.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    let top = r.top - mh - 8; if (top < 8) top = Math.min(r.bottom + 8, innerHeight - mh - 8);
    const left = Math.max(8, Math.min(innerWidth - mw - 8, li.classList.contains('me') ? r.right - mw : r.left));
    menu.style.top = Math.round(top) + 'px'; menu.style.left = Math.round(left) + 'px';
    clearTimeout(chatTimer);
  }
  function closeReactMenu() {
    if (menu.hidden) return;
    menu.hidden = true; if (menuLi) menuLi.classList.remove('picked'); menuLi = null;
    if (chatBox.classList.contains('open')) chatTimer = setTimeout(closeChatSoon, 12000);
  }
  document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) closeReactMenu(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeReactMenu(); });
  window.addEventListener('resize', closeReactMenu);
  msgs.addEventListener('scroll', () => { if (!menu.hidden && menuLi) { const r = menuLi.getBoundingClientRect(), mr = msgs.getBoundingClientRect(); if (r.bottom < mr.top || r.top > mr.bottom) closeReactMenu(); } }, { passive: true });

  const pressable = t => { const li = t.closest && t.closest('li.msg[data-key]'); return li && !t.closest('audio, a, .reacts, .quote') ? li : null; };
  msgs.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const li = pressable(e.target); if (!li) return;
    clearTimeout(pressTimer); pressAt = [e.clientX, e.clientY];
    pressTimer = setTimeout(() => { pressTimer = null; swallowClick = true; buzz(15); openReactMenu(li); }, 450);
  });
  msgs.addEventListener('pointermove', e => { if (pressTimer && pressAt && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 10) { clearTimeout(pressTimer); pressTimer = null; } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => msgs.addEventListener(ev, () => { clearTimeout(pressTimer); pressTimer = null; }));
  msgs.addEventListener('contextmenu', e => { const li = pressable(e.target); if (!li) return; e.preventDefault(); if (menuLi !== li) { clearTimeout(pressTimer); pressTimer = null; swallowClick = true; openReactMenu(li); } });
  msgs.addEventListener('click', e => {
    if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); return; }
    const li = pressable(e.target); if (!li || li.classList.contains('photo')) return;
    const now = Date.now();
    if (lastTap.li === li && now - lastTap.at < 320) { lastTap = { li: null, at: 0 }; quickHeart(li); return; }
    lastTap = { li, at: now };
  }, true);

  function openSettings() {
    loadBizForm(); $('#pref-door').checked = prefs.door; $('#pref-beep').checked = prefs.beep; $('#pref-text').checked = prefs.text; $('#pref-vibrate').checked = prefs.vibrate && CAN_VIBRATE;
    $('#pref-vibrate').disabled = !CAN_VIBRATE;
    $('#pref-translate').checked = prefs.translate && TR_OK; $('#pref-translate').disabled = !TR_OK;
    if (!TR_OK) $('#trnote').textContent = T("Translation isn't available in this version of the app");
    $('#vibnote').textContent = CAN_VIBRATE ? T('For beeps and new messages') : T("This device or browser can't vibrate from a web page");
    $('#settings').hidden = false; $('#settingsclose').focus();
  }
  for (const id of ['#settingsbtn', '#settingsbtn2']) $(id).addEventListener('click', openSettings);
  $('#settingsclose').addEventListener('click', closeSheets);
  $('#settings').addEventListener('click', e => { if (e.target.id === 'settings') closeSheets(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheets(); });
  for (const k of ['beep', 'text', 'vibrate', 'translate', 'door']) {
    $('#pref-' + k).addEventListener('change', e => {
      prefs[k] = e.target.checked;
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
      if (k === 'vibrate' && prefs.vibrate) buzz([60]);
      if (k === 'translate' && members().length) {
        sysLine(prefs.translate ? T('Messages will be translated into {0} on this device. Nothing you read or write is sent to a translation service.', langName(readLang()))
          : T('Translation is off. Messages show exactly as written.'));
        members().forEach(prepareTranslation); updateTrBadge(); renderStage();
      }
    });
  }
  $('#testbeep').addEventListener('click', () => { unlockAudio(); setTimeout(() => playSound(BEEP_SOUND, vol('beep')), 30); buzz([80, 60, 80, 60, 180]); });
  $('#testdoor').addEventListener('click', () => { unlockAudio(); loadClip('open'); loadClip('close'); setTimeout(() => playClip('open', .8, vol('join')), 60); setTimeout(() => playClip('close', .8, vol('leave')), 1700); });
  $('#testtext').addEventListener('click', () => { unlockAudio(); setTimeout(() => playSound(TEXT_SOUND, vol('text')), 30); buzz(40); });
  // Volume sliders: move one and you hear that sound at the new level.
  {
    const rows = [['join', 'Someone joins'], ['leave', 'Someone leaves'], ['beep', 'Beep'], ['text', 'New message'], ['react', 'Reactions'], ['live', 'Live reactions'], ['ring', 'Ringing']];
    const sample = k => { unlockAudio(); const v = vol(k);
      setTimeout(() => { if (k === 'join') { loadClip('open'); playClip('open', .8, v); } else if (k === 'leave') { loadClip('close'); playClip('close', .8, v); }
        else if (k === 'live') playSound(LIVE_SOUND.fire, v);
        else playSound(k === 'beep' ? BEEP_SOUND : k === 'react' ? REACT_SOUND : TEXT_SOUND, v); }, 30); };
    const box = $('#volrows');
    for (const [k, word] of rows) {
      const row = document.createElement('label'); row.className = 'volrow';
      const name = document.createElement('span'); name.textContent = T(word);
      const r = document.createElement('input'); r.type = 'range'; r.min = 0; r.max = 100; r.step = 5; r.value = VOL[k]; r.setAttribute('aria-label', T(word));
      const pct = document.createElement('small'); pct.textContent = VOL[k] + '%';
      r.addEventListener('input', () => { VOL[k] = +r.value; pct.textContent = r.value + '%'; });
      r.addEventListener('change', () => { VOL[k] = +r.value; try { localStorage.setItem(VOL_KEY, JSON.stringify(VOL)); } catch (_) {} sample(k); });
      row.append(name, r, pct); box.appendChild(row);
    }
  }
  const talkStartSound = () => tones([[1900, 0, .07, .1]]);
  const talkEndSound = () => tones([[1200, 0, .06, .09]]);

  function sendChirp() {
    if (!talkReady() || Date.now() - lastChirp < 2000) return;
    lastChirp = Date.now();
    sendAll({ t: 'chirp' }, 6);
    const b = $('#chirp'); b.classList.add('sent'); b.querySelector('span').textContent = T('Beeped!');
    setTimeout(() => { b.classList.remove('sent'); b.querySelector('span').textContent = T('Beep'); }, 1500);
  }
  function gotChirp(L) {
    const played = !prefs.beep || playSound(BEEP_SOUND, vol('beep'));
    buzz([80, 60, 80, 60, 180]);
    sysLine(isGroup() ? T('{0} beeped everyone.', otherName(L)) : T('{0} beeped you.', otherName(L)));
    const el = tileOf(L); el.classList.remove('beeped'); void el.offsetWidth; el.classList.add('beeped');
    if (!played) $('#soundon').hidden = false;
    notifyNew();
  }

  function silentStream() {
    const ac = audioCtx();
    const d = ac.createMediaStreamDestination();
    silentTrack = d.stream.getAudioTracks()[0];
    return d.stream;
  }
  // For each person, the device that dialled opens the audio link; the other side answers (see peer.on('call')).
  function startCall(L) {
    if (!L || !inSession || !L.dialer || L.relinking || L.gone || L.proto < 6 || !peer || !peer.open || !audioCtx()) return;
    endCall(L);
    let call = null;
    try { call = pcFor(L).call(L.id, silentStream(), { metadata: { cher: 'talk' } }); } catch (_) {}
    if (call) setupCall(L, call);
  }
  function setupCall(L, call) {
    L.call = call; call._ready = false;
    call.on('stream', remote => {
      if (L.call !== call) return;
      call._ready = true;
      if (!L.audio) { L.audio = document.createElement('audio'); L.audio.autoplay = true; L.audio.setAttribute('playsinline', ''); L.audio.hidden = true; document.body.append(L.audio); }
      L.audio.srcObject = remote;
      L.audio.play().then(() => { $('#soundon').hidden = true; }).catch(() => { $('#soundon').hidden = false; });
      // Already talking when this person's audio link came up: send them the microphone too.
      if (talk && talk.live && talk.stream) { const s = senderOf(call); if (s) s.replaceTrack(talk.stream.getAudioTracks()[0]).catch(() => {}); }
      setTalkUI();
    });
    call.on('close', () => {
      if (L.call !== call) return;
      L.call = null; remoteTalking(L, false); setTalkUI();
      if (inSession && L.dialer && !L.relinking && !L.gone) setTimeout(() => { if (!L.call && !L.gone) startCall(L); }, 2000);
    });
    call.on('error', () => {});
    setTalkUI();
  }
  function endCall(L) {
    const c = L.call; L.call = null;
    if (c) { try { c.close(); } catch (_) {} }
    if (L.audio) L.audio.srcObject = null;
  }
  function senderOf(call) {
    try { return call.peerConnection.getSenders().find(x => !x.track || x.track.kind === 'audio') || null; } catch (_) { return null; }
  }
  const readyCalls = () => members().filter(L => L.call && L.call._ready && !L.relinking).map(L => L.call);

  async function startTalk() {
    if (talk || !talkReady()) return;
    if (!readyCalls().length) { note(T('The walkie-talkie is still connecting. Try again in a moment.')); members().forEach(L => { if (!L.call) startCall(L); }); return; }
    const t = { start: Date.now(), stream: null, latched: false, live: false };
    talk = t; setTalkUI(); talkStartSound();
    t.cap = setTimeout(() => { if (talk === t) stopTalk(); }, 120000);   // safety: stop after 2 minutes
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) {
      if (talk === t) { talk = null; clearTimeout(t.cap); setTalkUI(); }
      note(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
        ? T('Telegrf needs permission to use the microphone. Allow it in your browser or phone settings, then try again.')
        : e && e.name === 'NotFoundError' ? 'No microphone was found on this device.' : T("Couldn't start the microphone. Another app may be using it."), 'warn');
      return;
    }
    if (talk !== t) { stream.getTracks().forEach(x => x.stop()); return; }   // let go before the mic opened
    t.stream = stream;
    const raw = stream.getAudioTracks()[0], mic = voiceWrap(raw); if (mic !== raw) stream.addTrack(mic);
    const results = await Promise.all(readyCalls().map(call => { const s = senderOf(call); return s ? s.replaceTrack(mic).then(() => true, () => false) : false; }));
    if (!results.some(Boolean)) { stopTalk(); note(T("Couldn't start talking. Try again.")); return; }
    if (talk !== t) return;
    t.live = true;
    sendAll({ t: 'ptt', on: 1 }, 6);
    setTalkUI();
  }
  function stopTalk() {
    const t = talk; if (!t) return;
    talk = null; clearTimeout(t.cap);
    for (const L of members()) { const s = L.call && senderOf(L.call); if (s) s.replaceTrack(silentTrack || null).catch(() => {}); }
    if (t.stream) t.stream.getTracks().forEach(x => x.stop());
    if (t.live) { sendAll({ t: 'ptt', on: 0 }, 6); talkEndSound(); }
    setTalkUI();
  }
  function remoteTalking(L, on) {
    clearTimeout(L.talkTimer);
    const was = L.talking; L.talking = !!on;
    if (on) {
      if (!was) talkStartSound();
      L.talkTimer = setTimeout(() => remoteTalking(L, false), 130000);
      if (L.audio && L.audio.srcObject && L.audio.paused) L.audio.play().catch(() => { $('#soundon').hidden = false; });
    } else if (was) talkEndSound();
    const who = members().filter(x => x.talking);
    const el = $('#talking');
    el.textContent = who.length ? who.map(nameOf).join(' and ') + (who.length > 1 ? ' are' : ' is') + ' talking…' : '';
    el.hidden = !who.length;
    renderStage();
  }
  function setTalkUI() {
    const tb = $('#talkbar'), ptt = $('#ptt');
    tb.hidden = !(inSession && members().some(L => L.proto >= 6)) || (!flags.walkie && !flags.beep);
    $('#ptt').hidden = !flags.walkie; $('#chirp').hidden = !flags.beep; tb.classList.toggle('one', !flags.walkie || !flags.beep);
    const ok = talkReady(), callOk = readyCalls().length > 0;
    $('#chirp').disabled = !ok;
    ptt.disabled = !talk && !(ok && callOk);
    ptt.classList.toggle('live', !!talk);
    $('#pip').classList.toggle('live', !!talk);
    const me = document.querySelector('.tile.me'); if (me) me.classList.toggle('talking', !!talk);
    ptt.setAttribute('aria-pressed', talk ? 'true' : 'false');
    $('#pttlabel').textContent = talk ? (talk.latched ? T('Talking… tap to stop') : T('Talking… let go to stop'))
      : ok && callOk ? T('Hold to talk') : ok ? T('Walkie-talkie connecting…') : T('Hold to talk');
    if (vid && vid.joined) { ptt.disabled = true; $('#pttlabel').textContent = T('On a video call'); }
  }

  // Hold to talk; a quick tap locks it on until you tap again.
  function pressTalk() { if (talk && talk.latched) { stopTalk(); return; } if (!talk) startTalk(); }
  function releaseTalk() {
    const t = talk; if (!t || t.latched) return;
    if (Date.now() - t.start < 350) { t.latched = true; setTalkUI(); } else stopTalk();
  }
  const pttBtn = $('#ptt');
  pttBtn.addEventListener('pointerdown', e => { e.preventDefault(); try { pttBtn.setPointerCapture(e.pointerId); } catch (_) {} pressTalk(); });
  pttBtn.addEventListener('pointerup', releaseTalk);
  pttBtn.addEventListener('pointercancel', releaseTalk);
  pttBtn.addEventListener('contextmenu', e => e.preventDefault());
  pttBtn.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); pressTalk(); } });
  pttBtn.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); releaseTalk(); } });
  $('#chirp').addEventListener('click', sendChirp);
  $('#mic').addEventListener('click', startRecording);
  $('#reccancel').addEventListener('click', () => stopRecording(false));
  function gotMessage(L, m) {
    if (typeof m.text !== 'string' || !m.text.trim()) return;
    if (m.id) {
      sendTo(L, { t: 'msgack', id: m.id });
      const key = L.id + '/' + m.id;
      if (seenMsgs.has(key)) return;          // a resend after a reconnect: already shown
      seenMsgs.add(key);
    }
    hideTyping();
    const text = m.text.slice(0, 5000);
    const re = m.re && typeof m.re.k === 'string' ? { k: m.re.k.slice(0, 80), n: String(m.re.n || '').slice(0, 40), s: String(m.re.s || '').slice(0, 160) } : null;
    const li = bubble(text, false, re);
    if (m.id) li.dataset.key = L.id + '/' + m.id;
    li.dataset.from = L.id; li.dataset.name = nameOf(L);
    if (isGroup()) senderLabel(li, L);
    li._text = text;
    const late = m.id && lateEdits.get(L.id + '/' + m.id);
    if (late) { lateEdits.delete(L.id + '/' + m.id); if (late.del) { showDeleted(li, T('{0} deleted this message', nameOf(L))); return; } setBubbleText(li, late.text.slice(0, 5000)); markEdited(li); }
    translateBubble(li, li._text, typeof m.lang === 'string' ? m.lang : L.lang);
    if ($('#stage').classList.contains('full') && !document.body.classList.contains('live')) setTimeout(() => vidToast(nameOf(L) + ': ' + ((li._tr || li._body.textContent) || '').trim()), li.classList.contains('trwait') ? 1500 : 0);
    messageAlert(); notifyNew();
  }

  // ---------- translation ----------
  // Incoming messages are translated on this device by Mozilla's Firefox Translations engine, running in a
  // background worker. Only language packs (dictionary/model files) are downloaded; message text never
  // leaves the device. Each person picks the language they want to read; senders mark what they write in.
  const LANGS = [
    ['en', 'English', 'English'], ['es', 'Español', 'Spanish'], ['fr', 'Français', 'French'],
    ['zh-Hans', '中文（简体）', 'Chinese, Simplified'], ['zh-Hant', '中文（繁體）', 'Chinese, Traditional'],
    ['pt', 'Português', 'Portuguese'], ['nl', 'Nederlands', 'Dutch'], ['ru', 'Русский', 'Russian'], ['ja', '日本語', 'Japanese'],
    ['de', 'Deutsch', 'German'], ['it', 'Italiano', 'Italian'], ['ar', 'العربية', 'Arabic'], ['hi', 'हिन्दी', 'Hindi'],
    ['ko', '한국어', 'Korean'], ['vi', 'Tiếng Việt', 'Vietnamese'], ['uk', 'Українська', 'Ukrainian'], ['pl', 'Polski', 'Polish'],
    ['tr', 'Türkçe', 'Turkish'], ['id', 'Bahasa Indonesia', 'Indonesian'], ['tl', 'Tagalog', 'Tagalog'],
    ['jam', 'Jamaican Patwa', 'Jamaican Patwa'],
  ];
  const LANG_EN = Object.fromEntries(LANGS.map(l => [l[0], l[2]]));
  const LATIN = new Set(['en', 'es', 'fr', 'pt', 'nl', 'de', 'it', 'pl', 'tr', 'id', 'tl', 'vi', 'jam']);
  const TR_OK = !!(window.Worker && window.WebAssembly && (CFG.MODELS_URL || CFG.SITE_URL) && !window.CHER_NO_TRANSLATE);
  const store = { get: k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} } };
  // What to translate into. Until the person picks, it's the phone's language, so foreign messages are
  // translated without anyone having to find the setting. '' = off (only when the person chooses Off).
  const savedLang = store.get('cher-lang');
  let myLang = LANG_EN[savedLang] ? savedLang : (deviceLang() || 'en');
  // Language names in the app's own language (Español, Inglés…), from the browser's built-in list.
  const langNamer = (() => { try { return new Intl.DisplayNames([UI], { type: 'language' }); } catch (_) { return null; } })();
  function langName(code) {
    if (code === 'jam') return T('Jamaican Patwa');
    if (UI === 'en' || !langNamer) return LANG_EN[code] || code;
    try { const n = langNamer.of(code); return n && n !== code ? n.charAt(0).toLocaleUpperCase(UI) + n.slice(1) : LANG_EN[code] || code; } catch (_) { return LANG_EN[code] || code; }
  }

  function deviceLang() {
    for (const raw of navigator.languages || [navigator.language || '']) {
      const l = String(raw).toLowerCase();
      if (/^zh-(tw|hk|mo)|^zh-hant/.test(l)) return 'zh-Hant';
      if (/^zh/.test(l)) return 'zh-Hans';
      if (/^fil/.test(l)) return 'tl';
      const b = l.split('-')[0];
      if (LANG_EN[b]) return b;
    }
    return null;
  }
  const writeLang = () => myLang;                                // a hint only; each message's words decide
  const readLang = () => (!prefs.translate || !flags.translation ? '' : myLang === 'jam' ? 'en' : myLang);   // '' = show as written

  // Which language a message is really in: the sender's language, corrected by the writing system and,
  // for languages written in the Latin alphabet, by a quick check for everyday English words.
  const EN_WORDS = new Set(("the and you are is it to of in that this what for with have be not your i my me we can do will just so but are was how where when " +
    "hello hi hey thanks thank yes yeah ok okay good morning night bye please love what's i'm you're it's don't see soon tomorrow today friend how's").split(' '));
  const HINT_WORDS = {
    es: 'el la los las de que y en un una es por para con no se lo como pero más mi tu está qué hola gracias bien bueno buenos buenas amigo muy estoy estás hoy mañana dónde cuándo vamos quiero tengo',
    fr: 'le la les de des et en un une est pour pas que qui je tu vous ne avec mais sur ça bonjour merci oui salut bien très suis demain',
    pt: 'o a os as de que e em um uma é para com não se do da mas você eu está olá obrigado obrigada tudo bem muito estou amanhã',
    nl: 'de het een en van ik je is niet dat die in op met voor maar wat',
    de: 'der die das und ist nicht ich du sie es ein eine mit auf für zu was wie aber hallo danke gut sehr morgen',
    it: 'il la le di che e un una è per non con mi ti ma come sono questo ciao grazie bene molto domani',
    pl: 'i w nie na to się że jest z do co jak ale tak',
    tr: 've bir bu da de ne ben sen mi için ama çok var',
    id: 'dan yang di ini itu saya kamu tidak ada dengan untuk apa',
    tl: 'ang ng sa na ako ikaw ka mo ko hindi ito ba at po',
    vi: 'và là của có không tôi bạn này cho với một được',
  };
  const HINT_SETS = Object.fromEntries(Object.entries(HINT_WORDS).map(([k, v]) => [k, new Set(v.split(' '))]));
  function sourceLang(text, hint) {
    const n = re => (text.match(re) || []).length;
    const hangul = n(/[가-힯]/g), kana = n(/[぀-ヿ]/g), han = n(/[一-鿿]/g);
    const cyr = n(/[Ѐ-ӿ]/g), arab = n(/[؀-ۿ]/g), deva = n(/[ऀ-ॿ]/g), latin = n(/[a-zÀ-ɏ]/gi);
    const top = Math.max(hangul, kana + han, cyr, arab, deva, latin);
    if (!top) return null;                                   // only numbers, emoji or symbols
    if (top === hangul) return 'ko';
    if (top === kana + han) return kana ? 'ja' : (hint === 'zh-Hant' ? 'zh-Hant' : hint === 'ja' ? 'ja' : 'zh-Hans');
    if (top === cyr) return hint === 'uk' || /[іїєґ]/i.test(text) ? 'uk' : 'ru';
    if (top === arab) return 'ar';
    if (top === deva) return 'hi';
    // Latin letters
    if (hint === 'jam') return hint;
    // Go by the words first: people often write in a different language from the one they read in
    // (a phone set to Spanish typing "hello"). The sender's language only breaks a tie.
    const guess = guessLatin(text);
    if (guess !== 'en') return guess;
    const words = text.toLowerCase().match(/[a-zÀ-ɏ']+/g) || [];
    if (words.some(w => EN_WORDS.has(w))) return 'en';
    return hint && LATIN.has(hint) ? hint : 'en';
  }

  // A quick guess at which Latin-alphabet language a message is in, from everyday words and telltale letters.
  function guessLatin(text) {
    const lower = text.toLowerCase(), words = lower.match(/[a-zÀ-ɏ']+/g) || [];
    let en = 0; const score = {};
    for (const w of words) { if (EN_WORDS.has(w)) en++; for (const k in HINT_SETS) if (HINT_SETS[k].has(w)) score[k] = (score[k] || 0) + 1; }
    const bump = (re, ks, n) => { if (re.test(lower)) for (const k of ks) score[k] = (score[k] || 0) + n; };
    bump(/[¿¡ñ]/, ['es'], 2); bump(/[ãõ]/, ['pt'], 2); bump(/ç/, ['pt', 'fr', 'tr'], 1); bump(/ß/, ['de'], 2);
    bump(/[ğış]/, ['tr'], 2); bump(/[ąęłńśźż]/, ['pl'], 2); bump(/[ơưđ]/, ['vi'], 2); bump(/[àèù]/, ['fr', 'it'], 1); bump(/[êô]/, ['fr', 'pt'], 1);
    let best = null, top = 0;
    for (const k in score) if (score[k] > top) { top = score[k]; best = k; }
    const AMBIG = new Set(['no', 'a', 'o', 'e', 'i', 'de', 'en', 'la', 'le', 'me', 'mi', 'se', 'si', 'es', 'die', 'can', 'do', 'is', 'in']);
    const short = en === 0 && words.length <= 3 && words.some(w => !AMBIG.has(w) && HINT_SETS[best] && HINT_SETS[best].has(w));
    if (best && (top >= 2 || short) && top > en) return best;
    return 'en';
  }

  let trWorker = null, trSeq = 0;
  const trWait = new Map(), trProgress = new Map();
  function trw() {
    if (trWorker) return trWorker;
    trWorker = new Worker('translate-worker.js');
    trWorker.postMessage({ t: 'config', base: CFG.MODELS_URL || CFG.SITE_URL });
    trWorker.onmessage = e => {
      const m = e.data || {};
      if (m.t === 'progress') return showPackProgress(m);
      if (m.t === 'result') { const w = trWait.get(m.id); if (w) { trWait.delete(m.id); m.error ? w.reject(new Error(m.error)) : w.resolve(m.text); } }
    };
    trWorker.onerror = () => { for (const w of trWait.values()) w.reject(new Error('worker')); trWait.clear(); try { trWorker.terminate(); } catch (_) {} trWorker = null; };
    return trWorker;
  }
  function trCall(t, from, to, text) {
    if (window.CHER_TRANSLATE_HOOK) return Promise.resolve(window.CHER_TRANSLATE_HOOK(t, from, to, text));   // tests
    return new Promise((resolve, reject) => { const id = ++trSeq; trWait.set(id, { resolve, reject }); trw().postMessage({ t, id, from, to, text }); });
  }
  function packName(pair) { const [a, b] = pair.split(/-(?=[a-z]{2}(?:-H|$))/); return langName(a) + ' → ' + langName(b); }
  function showPackProgress(m) {
    let li = trProgress.get(m.pair);
    if (m.done >= m.total) { if (li) { li.textContent = T('Language pack ready: {0}.', packName(m.pair)); trProgress.delete(m.pair); } return; }
    if (!li) { li = document.createElement('li'); li.className = 'sys'; msgs.append(li); trProgress.set(m.pair, li); }
    li.textContent = T('Downloading the {0} language pack (one time only): {1} of {2}', packName(m.pair), fmtSize(m.done), fmtSize(m.total));
    scrollChat();
  }
  function wantTranslation(src) { const to = readLang(); return TR_OK && to && src && src !== 'jam' && src !== to ? to : null; }

  function translateBubble(li, text, hint) {
    const from = sourceLang(text, hint), to = wantTranslation(from);
    if (!to || /^\s*https?:\/\/\S+\s*$/.test(text)) return;
    li.classList.add('trwait');
    trCall('translate', from, to, text).then(out => {
      li.classList.remove('trwait');
      if (typeof out !== 'string' || !out.trim()) return;
      li._orig = text; li._tr = out.trim();
      const body = li._body || li; body.textContent = ''; linkify(body, li._tr);
      li.classList.add('tr'); li.title = T('Translated on this device. Press and hold for the original.');
      const mark = document.createElement('span'); mark.className = 'trmark'; mark.setAttribute('aria-label', 'translated'); body.append(mark);
      scrollChat();
    }, err => { li.classList.remove('trwait'); explainTrFailure(from, to, err); });
  }
  // When a message can't be translated, say why (once in a while), instead of quietly showing it as written.
  const trFailShown = new Map();
  function explainTrFailure(from, to, err) {
    const why = String(err && err.message || err || ''), key = from + '>' + to, now = Date.now();
    if (now - (trFailShown.get(key) || 0) < 60000) return;
    trFailShown.set(key, now);
    if (/unsupported/.test(why)) sysLine(T("Telegrf can't translate {0} into {1} yet, so this message shows as written.", langName(from), langName(to)));
    else if (/download|fetch|network|manifest|Failed/i.test(why)) sysLine(T("Couldn't download the {0} language pack. Check the internet connection; Telegrf will try again with the next message.", langName(from) + ' → ' + langName(to)));
    else sysLine(T("Translation didn't work on this device ({0}). The message shows as written.", why.slice(0, 80)));
  }
  // "Show original" (from the press-and-hold menu) shows what was actually written for a few seconds.
  let origTimer = null, origLi = null;
  function showOriginal(li, on) {
    if (!li || !li._orig) return;
    const body = li._body || li; body.textContent = ''; linkify(body, on ? li._orig : li._tr);
    li.classList.toggle('orig', on);
    if (!on) { const mark = document.createElement('span'); mark.className = 'trmark'; mark.setAttribute('aria-label', 'translated'); body.append(mark); }
  }
  function peekOriginal(li) {
    clearTimeout(origTimer); if (origLi && origLi !== li) showOriginal(origLi, false);
    origLi = li; showOriginal(li, true);
    origTimer = setTimeout(() => { showOriginal(li, false); if (origLi === li) origLi = null; }, 5000);
  }

  // Get the needed pack ready as soon as both languages are known, so the first message isn't slow.
  function prepareTranslation(L) {
    const from = L && L.lang && L.lang !== 'jam' ? L.lang : null, to = from && wantTranslation(from);
    if (!to || window.CHER_TRANSLATE_HOOK) return;
    trCall('prepare', from, to).catch(err => {
      if (/unsupported/.test(err && err.message)) return;
      trFailShown.set(from + '>' + to, Date.now());
      sysLine(T("Couldn't download the language pack. Messages will show as written; Telegrf will try again with the next one."));
    });
  }
  function setPeerLang(L, lang, first) {
    const was = L.lang;
    L.lang = lang && (LANG_EN[lang] ? lang : null);
    if (L.lang !== was || first) prepareTranslation(L);
    updateTrBadge();
  }
  function renderLangPicker() {
    for (const id of ['#mylang', '#mylang2']) {
      const sel = $(id); if (!sel) continue;
      if (!sel.options.length) for (const [code, own] of LANGS) {
        const o = document.createElement('option'); o.value = code; const local = langName(code);
        o.textContent = own === local || code.split('-')[0] === UI.split('-')[0] ? own : own + ' (' + local + ')'; sel.append(o);
      }
      sel.value = myLang;
    }
  }
  renderLangPicker();
  function setMyLang(v) {
    if (!LANG_EN[v] || v === myLang) return;
    myLang = v; store.set('cher-lang', v); renderLangPicker();
    if (!members().length) { location.reload(); return; }      // not in a call: switch the whole app now
    sendAll({ t: 'lang', lang: writeLang() });
    if (prefs.translate && TR_OK) sysLine(v === 'jam'
      ? T('Messages will be translated into English on this device. Your messages are sent exactly as you write them.')
      : T('Messages will be translated into {0} on this device. Nothing you read or write is sent to a translation service.', langName(v)));
    if ((STRINGS[v] ? v : 'en') !== UI) note(T('The new language will show after you leave this call.'));
    members().forEach(prepareTranslation); updateTrBadge(); renderStage();
  }
  for (const id of ['#mylang', '#mylang2']) $(id).addEventListener('change', e => setMyLang(e.target.value));
  const translating = L => { const from = L && L.lang && L.lang !== 'jam' ? L.lang : null; return from && wantTranslation(from) ? from : null; };
  function updateTrBadge() {
    const ms = members(), L = ms.length === 1 ? ms[0] : null, from = translating(L), to = from && wantTranslation(from);
    $('#trbadge').hidden = !to;
    if (to) $('#trbadgetext').textContent = langName(from) + ' → ' + langName(to);
    $('#stage').classList.toggle('trshown', !!to);
    if (ms.length > 1) renderStage();
  }

  // ---------- your photo and name ----------
  // Kept only on this device. Sent straight to the people you're connected with, who see it only while
  // connected (it is never saved on their side). Photos are shrunk and re-drawn, which removes hidden
  // details such as the location a picture was taken.
  let myName = (store.get('cher-name') || '').slice(0, 30);
  let myPhoto = store.get('cher-photo') || '';
  if (!/^data:image\/jpeg;base64,/.test(myPhoto)) myPhoto = '';
  const initialsOf = n => { const w = String(n || '').trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : (w[0] || '').slice(0, 1)).toUpperCase(); };
  // v105: a short "Getting started" list on the start screen until each step is done (or it's hidden)
  const flag = k => { try { return !!localStorage.getItem(k); } catch (_) { return false; } };
  const setFlag = k => { try { localStorage.setItem(k, '1'); } catch (_) {} };
  function renderStart() {
    const s1 = !!myName.trim(), s2 = flag('cher-connected'), s3 = contacts.length > 0;
    [['#st1', s1], ['#st2', s2], ['#st3', s3]].forEach(([id, d]) => $(id).classList.toggle('done', d));
    $('#startcard').hidden = flag('cher-start-hide') || (s1 && s2 && s3);
    $('#mecard').classList.toggle('noname', !s1);
    $('#mehint').hidden = s1 && !!myPhoto;
    $('#mehint').textContent = s1 ? T('Add a photo too, so people recognize you.') : T("Add your name and photo so people know who they're talking to.");
  }
  $('#starthide').addEventListener('click', () => { setFlag('cher-start-hide'); renderStart(); });
  $('#st1').addEventListener('click', () => { if (!myName.trim()) { $('#mecard').scrollIntoView({ block: 'center', behavior: 'smooth' }); $('#myname').focus(); } else $('#photofile').click(); });
  $('#st2').addEventListener('click', () => { const c = $('#mycode').closest('.card'); c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('glow'); setTimeout(() => c.classList.remove('glow'), 1800); });
  $('#st3').addEventListener('click', () => { const c = $('#contactscard'); if (c) { c.scrollIntoView({ block: 'center', behavior: 'smooth' }); c.classList.add('glow'); setTimeout(() => c.classList.remove('glow'), 1800); } });
  $('#starthelp').addEventListener('click', async () => { await guideOpen(); const d = $('#guidebody .gsec'); if (d) d.open = true; });
  // v105: connecting without a name: ask once, so the other person sees who they're talking to and can save you
  let nameAsked = false, nsPhoto = '';
  function askNameSoon() {
    if (nameAsked || myName.trim() || flag('cher-name-skip-' + new Date().toDateString()) || (navigator.webdriver && !window.__cherAskName)) return;
    nameAsked = true;
    setTimeout(() => {
      if (myName.trim() || !inSession) return;
      nsPhoto = ''; $('#nsphoto').hidden = !myPhoto; if (myPhoto) $('#nsphoto').src = myPhoto; $('#nspick').classList.toggle('has', !!myPhoto);
      $('#nsname').value = ''; $('#namesheet').hidden = false; $('#nsname').focus();
    }, 1200);
  }
  $('#nsfile').addEventListener('change', e => { setPhotoFrom(e.target).then(() => { $('#nsphoto').hidden = !myPhoto; if (myPhoto) $('#nsphoto').src = myPhoto; $('#nspick').classList.toggle('has', !!myPhoto); }); });
  $('#nssave').addEventListener('click', () => {
    const v = $('#nsname').value.replace(/\s+/g, ' ').trim().slice(0, 30);
    if (!v) { $('#nsname').focus(); return; }
    myName = v; store.set('cher-name', v); $('#myname').value = v; sendProfile(false); renderMe();
    $('#namesheet').hidden = true;
  });
  $('#nsname').addEventListener('keydown', e => { if (e.key === 'Enter') $('#nssave').click(); });
  $('#nsskip').addEventListener('click', () => { setFlag('cher-name-skip-' + new Date().toDateString()); $('#namesheet').hidden = true; });
  function renderMe() {
    const has = !!myPhoto;
    for (const [img, box] of [['#myphoto', '#mypick'], ['#pipphoto', '#pip']]) {
      const el = $(img); el.hidden = !has; if (has) el.src = myPhoto; else el.removeAttribute('src');
      $(box).classList.toggle('has', has);
    }
    $('#removephoto').hidden = !has;
    if (document.activeElement !== $('#myname')) $('#myname').value = myName;
    try { renderStart(); } catch (_) {}
    if (isGroup()) renderStage();
  }
  // ---------- photos in the chat ----------
  // Re-drawn at up to 2560 px on the long side: still sharp on any phone, quick to send, and redrawing drops the
  // hidden details cameras store in photos (location, phone model). Animated GIFs go as they are.
  const CHAT_PHOTO_MAX = 2560;
  async function chatPhoto(f) {
    const url = URL.createObjectURL(f);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      if (!img.naturalWidth) return null;
      let blob;
      if (f.type === 'image/gif' && f.size < 15 * 1024 * 1024) blob = f;
      else {
        const k = Math.min(1, CHAT_PHOTO_MAX / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.9));
        if (!blob) return null;
      }
      const name = blob === f ? f.name : (f.name || 'photo').replace(/\.[^.]*$/, '') + '.jpg';
      return { name, size: blob.size, type: blob.type || 'image/jpeg', photo: true, blob, url: URL.createObjectURL(blob),
        read: (o, n) => blob.slice(o, o + n).arrayBuffer() };
    } catch (_) { return null; } finally { URL.revokeObjectURL(url); }
  }
  function attachPhoto(li, url, name, blob) {
    const acts = li.querySelector('.actions'); acts.hidden = false; acts.textContent = '';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chatimg'; b.setAttribute('aria-label', T('Open photo'));
    const im = document.createElement('img'); im.alt = T('Photo'); im.decoding = 'async'; im.src = url;
    im.onload = () => { im.style.width = Math.round(Math.min(240, 220 * im.naturalWidth / im.naturalHeight)) + 'px'; if (msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < im.height + 80) scrollChat(); };
    im.onerror = () => { b.remove(); const a = document.createElement('a'); a.className = 'btn quiet'; a.href = url; a.download = name; a.textContent = T('Save photo'); acts.append(a); };
    b.append(im); acts.append(b);
    b.addEventListener('click', e => {
      e.stopPropagation();
      if (b._tap) { clearTimeout(b._tap); b._tap = null; quickHeart(li); return; }   // double tap: heart
      b._tap = setTimeout(() => { b._tap = null; openViewer(url, name, blob); }, 280);
    });
  }
  let viewing = null;
  function openViewer(url, name, blob) {
    viewing = { url, name, blob };
    const v = $('#viewer'); $('#viewer-img').src = url; v.hidden = false;
    let file = null; try { file = blob && new File([blob], name, { type: blob.type || 'image/jpeg' }); } catch (_) {}
    viewing.file = file;
    $('#viewer-share').hidden = NATIVE ? false : !(file && navigator.canShare && navigator.canShare({ files: [file] }));
    $('#viewer-close').focus();
  }
  function closeViewer() { $('#viewer').hidden = true; $('#viewer-img').removeAttribute('src'); viewing = null; }
  async function nativeSavePhoto(v) {
    const r0 = await nat('saveOpen', { name: v.name, mime: v.blob.type || 'image/jpeg' });
    const buf = new Uint8Array(await v.blob.arrayBuffer());
    for (let o = 0; o < buf.length; o += 512 * 1024) await nat('saveAppend', { handle: r0.handle, data: toB64(buf.subarray(o, o + 512 * 1024)) });
    return nat('saveClose', { handle: r0.handle });
  }
  $('#viewer-close').addEventListener('click', closeViewer);
  $('#viewer').addEventListener('click', e => { if (e.target.id === 'viewer' || e.target.id === 'viewer-img') closeViewer(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#viewer').hidden) closeViewer(); });
  $('#viewer-save').addEventListener('click', async () => {
    const v = viewing; if (!v) return;
    if (NATIVE && v.blob) {
      try { const r = await nativeSavePhoto(v); note(T('Saved to {0}.', r.location || T('Downloads'))); v.saved = r; }
      catch (_) { note(T("Couldn't save the photo. Check that the phone has free space."), 'warn'); }
      return;
    }
    const a = document.createElement('a'); a.href = v.url; a.download = v.name; document.body.append(a); a.click(); a.remove();
  });
  $('#viewer-share').addEventListener('click', async () => {
    const v = viewing; if (!v) return;
    if (NATIVE && v.blob) {
      try { const r = v.saved || (v.saved = await nativeSavePhoto(v)); await nat('shareFile', { uri: r.uri, mime: r.mime || v.blob.type }); } catch (_) {}
      return;
    }
    if (v.file) navigator.share({ files: [v.file] }).catch(() => {});
  });

  async function shrinkPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      g.drawImage(img, (W - w) / 2, (H - h) * 0.35, w, h);     // tall photos: keep the top (faces) in view
      let q = 0.9, out = c.toDataURL('image/jpeg', q);
      while (out.length > 900000 && q > 0.5) { q -= 0.08; out = c.toDataURL('image/jpeg', q); }
      return out;
    } finally { URL.revokeObjectURL(url); }
  }
  async function setPhotoFrom(input) {
    const f = input.files && input.files[0]; input.value = '';
    if (!f) return;
    try { myPhoto = await shrinkPhoto(f); } catch (_) { note(T("Couldn't use that picture. Try a different photo."), 'warn'); return; }
    store.set('cher-photo', myPhoto); renderMe(); sendProfile(true);
  }
  $('#photofile').addEventListener('change', e => setPhotoFrom(e.target));
  $('#pipfile').addEventListener('change', e => setPhotoFrom(e.target));
  $('#removephoto').addEventListener('click', () => {
    myPhoto = ''; try { localStorage.removeItem('cher-photo'); } catch (_) {}
    renderMe(); sendProfile(true);
  });
  let nameTimer = null;
  $('#myname').addEventListener('input', e => {
    myName = e.target.value.replace(/\s+/g, ' ').replace(/^\s+/, '').slice(0, 30);
    store.set('cher-name', myName.trim()); try { renderStart(); } catch (_) {}
    clearTimeout(nameTimer); nameTimer = setTimeout(() => sendProfile(false), 600);
  });
  $('#myname').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  function sendProfile(withPhoto) {
    for (const L of members()) {
      if (!live(L) || L.proto < 9) continue;
      sendTo(L, { t: 'profile', user: myName.trim(), biz: bizPayload() });
      if (withPhoto) sendPhoto(L);
    }
  }
  // Photos are sent in pieces: a sharp photo is bigger than one message on the connection can carry.
  const PHOTO_PIECE = 48000;
  function sendPhoto(L) {
    if (!myPhoto) { sendTo(L, { t: 'avatar', img: '' }); return; }
    if (L.proto < 10) { if (myPhoto.length < 200000) sendTo(L, { t: 'avatar', img: myPhoto }); return; }
    const id = uid(), n = Math.ceil(myPhoto.length / PHOTO_PIECE);
    for (let i = 0; i < n; i++) sendTo(L, { t: 'av', id, i, n, d: myPhoto.slice(i * PHOTO_PIECE, (i + 1) * PHOTO_PIECE) });
  }
  function gotPhotoPiece(L, m) {
    if (typeof m.d !== 'string' || !(m.n > 0 && m.n <= 60) || !(m.i >= 0 && m.i < m.n)) return;
    if (!L.photoIn || L.photoIn.id !== m.id) L.photoIn = { id: m.id, n: m.n, parts: new Array(m.n), got: 0 };
    const P = L.photoIn;
    if (P.parts[m.i] === undefined) { P.parts[m.i] = m.d; P.got++; }
    if (P.got === P.n) { const img = P.parts.join(''); L.photoIn = null; gotAvatar(L, { img }); }
  }
  function gotProfile(L, m) {
    if (typeof m.user !== 'string') return;
    L.user = m.user.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 30).trim();
    seenName(L); if (L.member) gotBiz(L, m.biz); else L.bizPending = m.biz;
    if (asking === L) renderAsk(L);
    renderStage(); markRuns(true);
  }
  function gotAvatar(L, m) {
    const img = typeof m.img === 'string' ? m.img : '';
    L.photo = img.length < 3000000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) ? img : '';
    if (asking === L) renderAsk(L);
    renderStage(); markRuns(true);
  }

  // ======================= v75: speech to text on this device, and the face-to-face translator =======================
  // ---------- the speech engine ----------
  const STT_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // A phone or tablet (the face-to-face translator is made for a phone lying on a table, not a computer)
  const STT_PHONE = STT_IOS || /Android|Mobi/i.test(navigator.userAgent);
  let sttModel = '';
  const STT_OK = !!(window.Worker && window.WebAssembly && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (CFG.SITE_URL || location.origin));
  const STT_LIB = CFG.STT_LIB || 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/dist/transformers.min.js';
  let sttW = null, sttSeq = 0, sttReady = false, sttProg = null;
  let sttFast = !!window.CHER_STT_HOOK;   // live words while still talking: only when the engine runs on the graphics chip (fast enough to do both)
  const sttWait = new Map(), sttListeners = new Set();
  function stw() {
    if (sttW) return sttW;
    sttW = new Worker('stt-worker.js', { type: 'module' });
    const site = (CFG.MODELS_URL || CFG.SITE_URL || location.origin).replace(/\/$/, '');
    // iPhone/iPad: processor only, one thread, and if the page was closed while the engine was loading last time
    // (Safari does that when it runs out of memory), use the smaller model so it doesn't happen again.
    const crashed = STT_IOS && store.get('cher-stt-try') === 'base';
    const model = CFG.STT_MODEL || (crashed || store.get('cher-stt-model') === 'tiny' ? 'Xenova/whisper-tiny' : 'Xenova/whisper-base');
    if (crashed) store.set('cher-stt-model', 'tiny');
    sttW.postMessage({ t: 'config', lib: STT_LIB, models: site + '/stt/hf/', ort: CFG.STT_ORT || undefined, model, noGpu: STT_IOS, threads: STT_IOS ? 1 : 0 });
    sttModel = model;
    sttW.onmessage = e => {
      const m = e.data || {};
      if (m.t === 'progress') { sttProg = m; for (const f of sttListeners) f('progress', m); return; }
      if (m.t === 'ready') { store.set('cher-stt-try', ''); sttReady = true; sttFast = !!m.gpu; store.set('cher-stt', '1'); for (const f of sttListeners) f('ready'); return; }
      if (m.t === 'error') { sttLoading = false; store.set('cher-stt-try', ''); for (const f of sttListeners) f('error', m.error); return; }
      if (m.t === 'result') { const w = sttWait.get(m.id); if (w) { sttWait.delete(m.id); m.error ? w.reject(new Error(m.error)) : w.resolve(m.text); } }
    };
    sttW.onerror = e => { for (const w of sttWait.values()) w.reject(new Error('worker')); sttWait.clear(); for (const f of sttListeners) f('error', String(e && e.message || 'worker')); try { sttW.terminate(); } catch (_) {} sttW = null; };
    return sttW;
  }
  const sttPrepare = () => {
    if (window.CHER_STT_HOOK) { sttReady = true; return; }
    // Even the small model closed the page last time: this iPhone doesn't have the memory for it right now.
    if (STT_IOS && store.get('cher-stt-try') === 'tiny') { store.set('cher-stt-try', ''); setTimeout(() => { for (const f of sttListeners) f('error', 'memory'); }, 0); return; }
    const w = stw();
    if (!sttReady && !sttLoading) { sttLoading = true; if (STT_IOS) store.set('cher-stt-try', sttModel.endsWith('tiny') ? 'tiny' : 'base'); }
    w.postMessage({ t: 'prepare' });
  };
  let sttLoading = false;
  // Leaving the page normally isn't a crash.
  addEventListener('pagehide', () => { if (sttLoading && !sttReady) store.set('cher-stt-try', ''); });
  // Whisper sometimes "hears" these in silence or noise; they're never kept.
  const STT_JUNK = /^[\s.,!?…-]*$|^\s*[[(].*[\])]\s*$|^(thank you( for watching)?|thanks for watching|you|bye|subtitles by .*|amara\.org.*)[.!]?$/i;
  function sttCall(audio, lang) {
    if (window.CHER_STT_HOOK) return Promise.resolve(window.CHER_STT_HOOK(audio, lang));   // tests
    return new Promise((resolve, reject) => { const id = ++sttSeq; sttWait.set(id, { resolve, reject }); stw().postMessage({ t: 'stt', id, lang, audio }, [audio.buffer]); })
      .then(t => STT_JUNK.test(t) ? '' : t);
  }
  // Record from the microphone until the person stops talking (or taps again). Gives 16 kHz mono sound.
  async function sttListen({ onLevel, onPartial, lang, maxMs = 25000, voiceWait = 8000 }) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const src = ac.createMediaStreamSource(stream), proc = ac.createScriptProcessor(4096, 1, 1), sink = ac.createGain(); sink.gain.value = 0;
    const chunks = []; let heard = false, quietSince = 0, floor = 0.006, stopped = false, partialBusy = false, lastPartial = 0;
    const started = performance.now();
    let finish; const done = new Promise(r => { finish = r; });
    const stop = () => { if (stopped) return; stopped = true; try { proc.disconnect(); src.disconnect(); } catch (_) {} stream.getTracks().forEach(t => t.stop()); finish(); };
    proc.onaudioprocess = e => {
      if (stopped) return;
      const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d));
      let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i]; const rms = Math.sqrt(s / (d.length / 4));
      if (!heard) floor = floor * 0.95 + Math.min(rms, 0.05) * 0.05;
      const loud = rms > Math.max(0.012, floor * 2.6), now = performance.now();
      if (onLevel) onLevel(Math.min(1, rms * 12));
      if (loud) { heard = true; quietSince = 0; } else if (heard && !quietSince) quietSince = now;
      if (heard && quietSince && now - quietSince > 1300) stop();
      if (!heard && now - started > voiceWait) stop();
      if (now - started > maxMs) stop();
      if (onPartial && sttFast && heard && !partialBusy && now - lastPartial > 2200 && (sttReady || window.CHER_STT_HOOK)) {
        partialBusy = true; lastPartial = now;
        sttCall(resample(chunks, ac.sampleRate), lang).then(t => { if (!stopped && t) onPartial(t); }, () => {}).finally(() => { partialBusy = false; });
      }
    };
    src.connect(proc); proc.connect(sink); sink.connect(ac.destination);
    return { stop, done: done.then(() => { ac.close().catch(() => {}); return heard ? resample(chunks, ac.sampleRate) : null; }) };
  }
  function resample(chunks, rate) {
    let n = 0; for (const c of chunks) n += c.length;
    const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    if (rate === 16000) return all;
    const r = rate / 16000, out = new Float32Array(Math.floor(n / r));
    for (let i = 0; i < out.length; i++) { const p = i * r, k = Math.floor(p), f = p - k; out[i] = (all[k] || 0) * (1 - f) + (all[k + 1] || 0) * f; }
    return out;
  }
  // Words in a language other than the app's own (each half of the translator speaks its own person's language)
  const TL = (lang, s, ...a) => (((STRINGS[lang] || {})[s]) || s).replace(/\{(\d)\}/g, (_, i) => a[i] != null ? a[i] : '');
  const nameIn = (code, inLang) => { try { const n = new Intl.DisplayNames([inLang === 'jam' ? 'en' : inLang], { type: 'language' }).of(code === 'jam' ? 'en' : code); return n ? n.charAt(0).toLocaleUpperCase(inLang) + n.slice(1) : LANG_EN[code]; } catch (_) { return LANG_EN[code] || code; } };
  // Read a translation out loud, only with voices that are on the device itself.
  function speakOut(text, lang) {
    try { const ss = window.speechSynthesis; if (!ss || !text) return;
      const tag = lang === 'zh-Hans' ? 'zh-CN' : lang === 'zh-Hant' ? 'zh-TW' : lang === 'tl' ? 'fil' : lang;
      const v = ss.getVoices().filter(x => x.localService !== false && x.lang && x.lang.toLowerCase().startsWith(tag.toLowerCase().split('-')[0]));
      const best = v.find(x => x.lang.toLowerCase() === tag.toLowerCase()) || v[0]; if (!best) return;
      ss.cancel(); const u = new SpeechSynthesisUtterance(text); u.voice = best; u.lang = best.lang; u.rate = 0.95; ss.speak(u);
    } catch (_) {}
  }

  // ---------- the face-to-face translator ----------
  // The phone lies on the table between two people. The top half faces the other person (upside down for you),
  // the bottom half faces you. Each side has a microphone; what one person says appears in the other's language.
  const f2f = { langs: [null, null], rec: null, side: -1, speak: store.get('cher-f2fspeak') === '1' };
  const F2F_LANGS = LANGS.map(l => l[0]).filter(c => c !== 'jam');
  function openF2F() {
    if (!STT_OK) { note(T("This browser can't do speech to text. Try Chrome or Safari."), 'warn'); return; }
    let pair = []; try { pair = JSON.parse(store.get('cher-f2f') || '[]'); } catch (_) {}
    const mine = F2F_LANGS.includes(myLang) ? myLang : UI !== 'en' && F2F_LANGS.includes(UI) ? UI : 'en';
    f2f.langs = [F2F_LANGS.includes(pair[0]) ? pair[0] : mine === 'es' ? 'en' : 'es', F2F_LANGS.includes(pair[1]) ? pair[1] : mine];
    if (f2f.langs[0] === f2f.langs[1]) f2f.langs[0] = f2f.langs[1] === 'en' ? 'es' : 'en';
    $('#f2f').hidden = false; document.body.classList.add('f2fon');
    for (const s of [0, 1]) { $('#f2fbig' + s).textContent = ''; $('#f2fsmall' + s).textContent = ''; }
    renderF2F(); awake(true);
    // On iPhone the two engines load one after the other, so they don't need all that memory at the same moment.
    const prepTr = () => { if (TR_OK && !$('#f2f').hidden) trCall('prepare', f2f.langs[0], f2f.langs[1]).catch(() => {}); };
    if (!sttReady) { sttPrepare(); if (!STT_IOS) prepTr(); else { const f = ev => { if (ev === 'ready' || ev === 'error') { sttListeners.delete(f); prepTr(); } }; sttListeners.add(f); } }
    else prepTr();
  }
  function closeF2F() { if (f2f.rec) f2f.rec.stop(); f2f.side = -1; $('#f2f').hidden = true; document.body.classList.remove('f2fon'); try { speechSynthesis.cancel(); } catch (_) {} if (!inSession) awake(false); }
  function renderF2F() {
    for (const s of [0, 1]) {
      const L = f2f.langs[s], other = f2f.langs[1 - s];
      $('#f2flang' + s).textContent = nameIn(L, L).toUpperCase();
      const st = $('#f2fstat' + s), busy = f2f.side === s;
      st.textContent = busy ? (f2f.phase === 'think' ? TL(L, 'Translating…') : TL(L, 'Listening…')) : !sttReady && sttProg ? TL(L, 'Getting ready… {0}%', Math.round(sttProg.done / sttProg.total * 100)) : TL(L, 'Live translation');
      st.className = 'f2fstat' + (busy ? ' on' : '');
      const mic = $('#f2fmic' + s); mic.classList.toggle('on', busy); mic.setAttribute('aria-label', busy ? TL(L, 'Stop') : TL(L, 'Tap and speak {0}', nameIn(L, L)));
      $('#f2fhint' + s).hidden = !!($('#f2fbig' + s).textContent || $('#f2fsmall' + s).textContent);
      $('#f2fhint' + s).textContent = TL(L, 'Tap the microphone and speak. It will show on the other side in {0}.', nameIn(other, L));
    }
    $('#f2fpair').textContent = codeShort(f2f.langs[1]) + ' ⇅ ' + codeShort(f2f.langs[0]);
    $('#f2fspeak').classList.toggle('on', f2f.speak); $('#f2fspeak').setAttribute('aria-pressed', f2f.speak ? 'true' : 'false');
  }
  const codeShort = c => c === 'zh-Hans' || c === 'zh-Hant' ? 'ZH' : c.toUpperCase();
  sttListeners.add((type, m) => {
    if ($('#f2f').hidden) return;
    if (type === 'error') { try { console.warn('Telegrf speech to text:', m); } catch (_) {} for (const s of [0, 1]) $('#f2fstat' + s).textContent = m === 'memory' ? TL(f2f.langs[s], 'This phone ran out of memory for speech to text. Close other apps and try again.') : TL(f2f.langs[s], "Speech to text couldn't load. Check the internet connection and try again."); return; }
    renderF2F();
  });
  async function f2fMic(s) {
    if (f2f.side === s && f2f.rec) { f2f.rec.stop(); return; }
    if (f2f.rec) { f2f.rec.stop(); await new Promise(r => setTimeout(r, 150)); }
    try { speechSynthesis.cancel(); } catch (_) {}
    const L = f2f.langs[s], O = f2f.langs[1 - s];
    f2f.side = s; f2f.phase = 'listen'; renderF2F();
    let rec;
    try { rec = await sttListen({ lang: L, onLevel: v => $('#f2fmic' + s).style.setProperty('--lvl', v.toFixed(2)), onPartial: t => { if (f2f.side === s) $('#f2fsmall' + s).textContent = t + '…'; } }); }
    catch (e) { f2f.side = -1; renderF2F(); mediaError(e, false); return; }
    f2f.rec = rec;
    const audio = await rec.done; f2f.rec = null;
    if (f2f.side !== s) return;
    if (!audio || audio.length < 16000 * 0.4) { f2f.side = -1; renderF2F(); return; }
    f2f.phase = 'think'; renderF2F();
    if (!sttReady) $('#f2fsmall' + s).textContent = TL(L, 'Getting ready…');
    let text = '';
    try { text = await sttCall(audio, L); } catch (_) { $('#f2fsmall' + s).textContent = TL(L, "Didn't catch that. Try again."); f2f.side = -1; renderF2F(); return; }
    if (!text) { $('#f2fsmall' + s).textContent = TL(L, "Didn't catch that. Try again."); f2f.side = -1; renderF2F(); return; }
    $('#f2fsmall' + s).textContent = text;
    let out = text;
    if (L !== O) { try { out = TR_OK ? await trCall('translate', L, O, text) : text; } catch (_) { out = text; } }
    $('#f2fbig' + (1 - s)).textContent = String(out || '').trim();
    $('#f2fbig' + s).textContent = '';
    f2f.side = -1; renderF2F();
    if (f2f.speak) speakOut(out, O);
  }
  // language picker: tap the pill in the middle
  function openF2FLangs() {
    const box = $('#f2flangs'); box.innerHTML = '';
    for (const s of [1, 0]) {
      const lab = document.createElement('label'); lab.className = 'lbl'; lab.textContent = s === 1 ? T('Your language (bottom)') : T('Their language (top)');
      const sel = document.createElement('select'); sel.className = 'ctinput';
      for (const c of F2F_LANGS) { const o = document.createElement('option'); o.value = c; o.textContent = langName(c) + (langName(c) !== nameIn(c, c) ? ' · ' + nameIn(c, c) : ''); sel.append(o); }
      sel.value = f2f.langs[s];
      sel.addEventListener('change', () => { f2f.langs[s] = sel.value; store.set('cher-f2f', JSON.stringify(f2f.langs)); for (const k of [0, 1]) { $('#f2fbig' + k).textContent = ''; $('#f2fsmall' + k).textContent = ''; } renderF2F(); if (TR_OK) trCall('prepare', f2f.langs[0], f2f.langs[1]).catch(() => {}); });
      box.append(lab, sel);
    }
    $('#f2flangsheet').hidden = false;
  }
  $('#f2fpair').addEventListener('click', openF2FLangs);
  $('#f2fswap').addEventListener('click', () => { f2f.langs.reverse(); store.set('cher-f2f', JSON.stringify(f2f.langs)); for (const k of [0, 1]) { $('#f2fbig' + k).textContent = ''; $('#f2fsmall' + k).textContent = ''; } renderF2F(); });
  $('#f2fmic0').addEventListener('click', () => f2fMic(0));
  $('#f2fmic1').addEventListener('click', () => f2fMic(1));
  $('#f2fclose').addEventListener('click', closeF2F);
  $('#f2fspeak').addEventListener('click', () => { f2f.speak = !f2f.speak; store.set('cher-f2fspeak', f2f.speak ? '1' : '0'); renderF2F(); });
  $('#mf2f').addEventListener('click', () => { closeMore(); openF2F(); });
  // Face-to-face is on hold for iPhone/iPad: Safari runs out of memory when speech to text and translation are both loaded.
  $('#mf2f').hidden = !(STT_OK && STT_PHONE && !STT_IOS);

  // ---------- talk to type, voice-note transcripts, live captions on calls (all on this device) ----------
  // Turn any piece of recorded sound into text, then into your reading language if it's in another one.
  async function textFor(audio, lang) {
    const said = await sttCall(audio, lang); if (!said) return { said: '' };
    const from = lang && lang !== 'jam' ? lang : sourceLang(said, null), to = wantTranslation(from);
    if (!to) return { said, from };
    try { return { said, from, tr: String(await trCall('translate', from, to, said) || '').trim() }; } catch (_) { return { said, from }; }
  }
  async function decodeTo16k(url) {
    const buf = await (await fetch(url)).arrayBuffer();
    const C = window.AudioContext || window.webkitAudioContext, ac = new C();
    const dec = await new Promise((ok, no) => ac.decodeAudioData(buf, ok, no)); ac.close().catch(() => {});
    const n = Math.ceil(dec.duration * 16000), off = new OfflineAudioContext(1, Math.max(1, n), 16000), s = off.createBufferSource(); s.buffer = dec; s.connect(off.destination); s.start();
    return (await off.startRendering()).getChannelData(0);
  }
  // A voice note gets a "Transcript" button under the player.
  function addTranscriptBtn(li, url) {
    if (!STT_OK) return;
    const acts = li.querySelector('.actions'); if (!acts || acts.querySelector('.vnt')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'vnt quiet'; b.textContent = T('Transcript');
    b.addEventListener('click', async () => {
      b.disabled = true; b.textContent = sttReady ? T('Listening to it…') : T('Getting speech to text ready…'); if (!sttReady) sttPrepare();
      let out = null; try { out = await textFor(await decodeTo16k(url), li.classList.contains('me') ? writeLang() : null); } catch (_) {}
      const p = document.createElement('p'); p.className = 'vntext'; p.dir = 'auto';
      p.textContent = !out || !out.said ? T("Couldn't make out any words.") : out.tr || out.said;
      if (out && out.tr) { p.title = out.said; const o = document.createElement('small'); o.textContent = T('Translated on this device'); p.append(document.createElement('br'), o); }
      b.replaceWith(p); scrollChat();
    });
    acts.append(b);
  }
  // Talk to type: speak, and it's written into the message box for you to check and send.
  let dictating = null;
  async function talkToType() {
    if (dictating) { dictating.stop(); return; }
    if (!sttReady) { sttPrepare(); note(T('Getting speech to text ready. The first time, it downloads about 75 MB.')); }
    const was = box.placeholder; box.placeholder = T('Listening… tap the paperclip to stop'); document.body.classList.add('dictating');
    let rec; try { rec = await sttListen({ lang: writeLang(), voiceWait: 10000, maxMs: 30000 }); } catch (e) { box.placeholder = was; document.body.classList.remove('dictating'); mediaError(e, false); return; }
    dictating = rec; const audio = await rec.done; dictating = null; document.body.classList.remove('dictating');
    if (!audio) { box.placeholder = was; return; }
    box.placeholder = T('Writing it out…');
    let text = ''; try { text = await sttCall(audio, writeLang()); } catch (_) {}
    box.placeholder = was;
    if (!text) { note(T("Didn't catch that. Try again.")); return; }
    box.value = (box.value ? box.value.replace(/\s*$/, ' ') : '') + text; grow(); setComposerMode(); box.focus();
  }
  // Live captions: what the other person says on a call shows as text, in your language. Their voice is turned
  // into text on YOUR phone, from the sound you're already hearing; nothing extra is sent anywhere.
  const caps = { on: false, taps: new Map(), timer: 0, log: [], saved: 0 };
  function capStreamOf(L) { const p = vpeer(L); return (p && p.remote) || (L.audio && L.audio.srcObject) || null; }
  function capTap(L, stream) {
    return sttTap(stream, audio => textFor(audio, L.lang && L.lang !== 'jam' ? L.lang : null).then(o => o && (o.tr || o.said)), t => { if (caps.on) showCaption(L, t); });
  }
  // Listen to one sound (a person's voice) and hand each sentence, as text, to onText. Runs on this device.
  function sttTap(stream, toText, onText) {
    const C = window.AudioContext || window.webkitAudioContext, ac = new C();
    const src = ac.createMediaStreamSource(stream), proc = ac.createScriptProcessor(4096, 1, 1), sink = ac.createGain(); sink.gain.value = 0;
    let chunks = [], heard = false, quiet = 0, floor = 0.004, start = 0;
    const flush = () => { const c = chunks; chunks = []; heard = false; quiet = 0; if (c.length < 4) return; const audio = resample(c, ac.sampleRate);
      toText(audio).then(t => { if (t) onText(t); }, () => {}); };
    proc.onaudioprocess = e => {
      const d = e.inputBuffer.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i]; const rms = Math.sqrt(s / (d.length / 4)), now = performance.now();
      if (!heard) floor = floor * 0.97 + Math.min(rms, 0.04) * 0.03;
      const loud = rms > Math.max(0.01, floor * 2.5);
      if (loud && !heard) { heard = true; start = now; chunks = chunks.slice(-3); }
      if (heard) chunks.push(new Float32Array(d)); else { chunks.push(new Float32Array(d)); if (chunks.length > 3) chunks.shift(); }
      if (heard) { if (loud) quiet = 0; else if (!quiet) quiet = now; if ((quiet && now - quiet > 800) || now - start > 12000) flush(); }
    };
    src.connect(proc); proc.connect(sink); sink.connect(ac.destination);
    return { stream, stop: () => { try { proc.disconnect(); src.disconnect(); } catch (_) {} ac.close().catch(() => {}); } };
  }
  function capSync() {
    if (!caps.on) return;
    const ms = members();
    for (const [id, t] of caps.taps) { const L = ms.find(x => x.id === id), s = L && capStreamOf(L); if (!s || s !== t.stream) { t.stop(); caps.taps.delete(id); } }
    for (const L of ms) { const s = capStreamOf(L); if (s && s.getAudioTracks().length && !caps.taps.has(L.id)) { try { caps.taps.set(L.id, capTap(L, s)); } catch (_) {} } }
    $('#capwait').hidden = caps.taps.size > 0;
  }
  function setCaptions(on) {
    caps.on = on; $('#mcaps').classList.toggle('on', on); $('#capbox').hidden = !on;
    if (on) { if (!sttReady) sttPrepare(); $('#caplines').textContent = ''; caps.log = []; caps.saved = 0; $('#capsave').hidden = true; capSync(); caps.timer = setInterval(capSync, 2000); }
    else { clearInterval(caps.timer); for (const t of caps.taps.values()) t.stop(); caps.taps.clear(); transcriptAsk(); }
  }
  function showCaption(L, text) {
    const box2 = $('#caplines'), p = document.createElement('p'); p.dir = 'auto';
    if (isGroup()) { const b = document.createElement('b'); b.textContent = nameOf(L) + ': '; p.append(b); }
    p.append(text); box2.append(p); while (box2.children.length > 3) box2.firstChild.remove();
    if (caps.log.length < 5000) caps.log.push({ at: Date.now(), who: nameOf(L), text: String(text) }); $('#capsave').hidden = false;
    setTimeout(() => { p.classList.add('old'); setTimeout(() => p.remove(), 600); }, 9000);
  }
  $('#mcaps').hidden = !STT_OK;
  if (navigator.webdriver) window.__cherCaps = { on: v => setCaptions(v), say: t => { const L = members()[0]; if (L) showCaption(L, t); }, n: () => caps.log.length };   // tests only
  $('#mcaps').addEventListener('click', () => { closeMore(); setCaptions(!caps.on); if (caps.on) note(T('Captions on. What others say shows here in your language, turned into text on this phone.')); });

  // ======================= v89: record the call, only if everyone agrees =======================
  // Recording needs a yes from every person in the call, shows a red badge on every screen while it runs, and anyone
  // can stop it. The video is made on the recording computer (the call, plus the document if one is open) and saved
  // there. Nothing is uploaded. If someone new joins, the recording stops, since they didn't agree to it.
  const REC_PROTO = 22, REC_MAX_MS = 2 * 60 * 60 * 1000;
  const REC_OK = typeof MediaRecorder === 'function' && !STT_PHONE && !!HTMLCanvasElement.prototype.captureStream;
  let callRec = null;            // { id, host, state: 'asking' | 'on', waiting, by, at, ... }
  let recAsk = null;         // a request waiting for my answer: { L, id }
  $('#mrec').hidden = !REC_OK;
  $('#mrec').addEventListener('click', () => { closeMore(); if (callRec) recStopPressed(); else recRequest(); });
  $('#recstop').addEventListener('click', recStopPressed);
  function recRequest() {
    if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return; }
    if (!vid) { note(T('Turn on video first, then record.'), 'warn'); return; }
    if (members().some(L => !(L.proto >= REC_PROTO))) { noteUpdate(T('Everyone in the call needs the latest Telegrf to record.')); return; }
    callRec = { id: uid(), host: true, state: 'asking', waiting: new Set(members().map(L => L.id)) };
    sendAll({ t: 'recask', id: callRec.id }, REC_PROTO);
    note(T('Asking everyone in the call to allow recording…'), null, 0);
    callRec.timer = setTimeout(() => recCancel(T("Not everyone answered, so the call isn't being recorded.")), 60000);
  }
  function recCancel(msg) {
    if (!callRec || !callRec.host || callRec.state !== 'asking') return;
    clearTimeout(callRec.timer); sendAll({ t: 'recoff', id: callRec.id }, REC_PROTO); callRec = null; note(msg, 'warn');
  }
  function gotRecAsk(L, m) {
    const id = String(m.id || '').slice(0, 20); if (!id) return;
    if (callRec || recAsk) { sendTo(L, { t: 'recans', id, ok: 0 }); return; }
    recAsk = { L, id };
    $('#recq').textContent = T('{0} wants to record this call: the video, the sound and any document being shown. The recording is saved only on their computer.', nameOf(L));
    $('#recsheet').hidden = false; $('#recyes').focus(); messageAlert();
  }
  function recAnswer(ok) {
    const a = recAsk; recAsk = null; $('#recsheet').hidden = true; if (!a) return;
    sendTo(a.L, { t: 'recans', id: a.id, ok: ok ? 1 : 0 });
    if (!ok) sysLine(T('You said no to recording.'), true);
  }
  $('#recyes').addEventListener('click', () => recAnswer(true));
  $('#recno').addEventListener('click', () => recAnswer(false));
  $('#recsheet').addEventListener('click', e => { if (e.target.id === 'recsheet') recAnswer(false); });
  function gotRecAns(L, m) {
    if (!callRec || !callRec.host || callRec.state !== 'asking' || String(m.id) !== callRec.id) return;
    if (!m.ok) { recCancel(T("{0} said no, so the call isn't being recorded.", nameOf(L))); return; }
    callRec.waiting.delete(L.id);
    if (![...callRec.waiting].some(id => members().some(x => x.id === id))) { clearTimeout(callRec.timer); recBegin(); }
  }
  function gotRecOn(L, m) {
    if (callRec && callRec.host) return;
    callRec = { id: String(m.id).slice(0, 20), host: false, state: 'on', by: L, at: Date.now() };
    sysLine(T('{0} started recording. Everyone agreed.', nameOf(L)), true); recBadge();
  }
  function gotRecOff(L, m) {
    if (recAsk && recAsk.L === L) { recAsk = null; $('#recsheet').hidden = true; }
    if (!callRec || callRec.host || callRec.by !== L) return;
    callRec = null; recBadge(); sysLine(T('{0} stopped recording.', nameOf(L)), true);
  }
  function gotRecStop(L, m) { if (callRec && callRec.host && callRec.state === 'on') recFinish(T('{0} stopped the recording.', nameOf(L))); }
  function recStopPressed() {
    if (!callRec) return;
    if (callRec.host) { if (callRec.state === 'on') recFinish(T('You stopped the recording.')); else recCancel(T('Recording cancelled.')); return; }
    sendTo(callRec.by, { t: 'recstop', id: callRec.id }); sysLine(T('You stopped the recording.'), true); callRec = null; recBadge();
  }
  // someone new joined, someone left, or the call ended
  function recPeopleChanged(L, joined) {
    if (!callRec) return;
    if (callRec.host && callRec.state === 'on' && joined) recFinish(T('Recording stopped because someone joined the call.'));
    else if (callRec.host && callRec.state === 'asking' && callRec.waiting.has(L.id) && !joined) { callRec.waiting.delete(L.id); if (!callRec.waiting.size) { clearTimeout(callRec.timer); recBegin(); } }
    else if (!callRec.host && callRec.by === L && !joined) { callRec = null; recBadge(); }
  }
  function recCallEnded() { try { const s = window.TelegrfBroadcast && TelegrfBroadcast.current(); if (s && s.where === 'call') { $('#bcbox').hidden = true; $('#bcpill').hidden = true; $('#bcstage').innerHTML = ''; document.body.classList.remove('bcstudio'); setTimeout(() => TelegrfBroadcast.stop(), 1500); } } catch (_) {}
    if (!callRec) return; if (callRec.host && callRec.state === 'on') recFinish(''); else if (callRec.host) { clearTimeout(callRec.timer); callRec = null; } else callRec = null; recBadge(); }

  // ---- making the video
  const recVideos = new Map();   // stream -> hidden <video> drawn onto the recording
  function recVideoFor(stream) {
    let v = recVideos.get(stream);
    if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = stream; v.play().catch(() => {}); recVideos.set(stream, v); }
    return v;
  }
  function recBegin() {
    if (!callRec || !vid) { callRec = null; return; }
    const W = 1280, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    let ac, dest;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); dest = ac.createMediaStreamDestination();
      const add = s => { if (s && s.getAudioTracks().length) { try { ac.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(dest); } catch (_) {} } };
      add(vid.local); for (const L of members()) { const p = vpeer(L); if (p && p.remote) add(p.remote); }
    } catch (_) { dest = null; }
    const bcs = window.TelegrfBroadcast && TelegrfBroadcast.current(), useBc = !!(bcs && bcs.where === 'call' && bcs.canvas);
    const stream = new MediaStream([...(useBc ? bcs.canvas.captureStream(30) : cv.captureStream(15)).getVideoTracks(), ...(dest ? dest.stream.getAudioTracks() : [])]);
    const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const type = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; } }) || '';
    let mr; try { mr = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: useBc ? 3500000 : 2500000 } : undefined); } catch (_) { callRec = null; note(T("This browser can't record calls. Try Chrome or Edge."), 'warn'); return; }
    const chunks = [];
    Object.assign(callRec, { state: 'on', at: Date.now(), mr, chunks, cv, g, ac, stream, type: mr.mimeType || type || 'video/webm' });
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.start(1000);
    callRec.bc = useBc; if (!useBc) callRec.draw = setInterval(recDraw, 66); callRec.cap = setTimeout(() => recFinish(T('Recording stopped after 2 hours.')), REC_MAX_MS);
    sendAll({ t: 'recon', id: callRec.id }, REC_PROTO);
    note(''); sysLine(useBc ? T('Recording the broadcast. Everyone agreed. It will be saved on this device.') : T('Recording. Everyone agreed. It will be saved on this computer.'), true); recBadge();
  }
  function recFit(g, src, sw, sh, x, y, w, h, cover) {
    if (!sw || !sh) return; const s = cover ? Math.max(w / sw, h / sh) : Math.min(w / sw, h / sh), dw = sw * s, dh = sh * s;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); g.restore();
  }
  function recDraw() {
    const r = callRec; if (!r || !r.g) return; const g = r.g, W = 1280, H = 720;
    g.fillStyle = '#0b0e13'; g.fillRect(0, 0, W, H);
    const people = [{ name: meName(), s: vid && vid.local, me: true }].concat(members().map(L => ({ name: nameOf(L), s: (vpeer(L) || {}).remote })));
    const dv = !docBox.hidden && docViewEls[0], d = dv && docs.get(dv.key);
    let tiles;
    if (d) {   // the document on the right, the people stacked on the left
      const th = Math.min(270, H / people.length); tiles = people.map((p, i) => [p, 0, i * th, 400, th]);
      const ax = 410, aw = W - ax - 10, ah = H - 20, ar = d.ar[d.page] || 0.773, pw = Math.min(aw, ah * ar), ph = pw / ar, px = ax + (aw - pw) / 2, py = 10 + (ah - ph) / 2;
      g.fillStyle = d.board ? '#2c4a38' : '#fff'; g.fillRect(px, py, pw, ph);
      if (!d.blank && dv.img.complete && dv.img.naturalWidth) g.drawImage(dv.img, px, py, pw, ph);
      g.fillStyle = '#111827'; g.textBaseline = 'middle';
      for (const f of d.fields.values()) {
        if (f.p !== d.page) continue; const [x, y, w, h] = f.r, fx = px + x * pw, fy = py + y * ph, fh = h * ph;
        if (f.t === 'cb' || f.t === 'rd') { if (f.v) { g.font = '700 ' + Math.max(8, fh * 0.9) + 'px sans-serif'; g.fillText('✓', fx + 1, fy + fh / 2); } continue; }
        if (f.v) { g.font = Math.max(7, Math.min(fh * 0.72, pw * 0.022)) + 'px Helvetica, Arial, sans-serif'; g.fillText(String(f.v).split('\n')[0], fx + 2, fy + fh / 2, w * pw - 3); }
      }
      if (dv.cv.width) g.drawImage(dv.cv, px, py, pw, ph);
    } else {
      const n = people.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), tw = W / cols, th = H / rows;
      tiles = people.map((p, i) => [p, (i % cols) * tw, Math.floor(i / cols) * th, tw, th]);
    }
    g.textBaseline = 'alphabetic';
    for (const [p, x, y, w, h] of tiles) {
      g.fillStyle = '#1a2030'; g.fillRect(x + 4, y + 4, w - 8, h - 8);
      const vt = p.s && p.s.getVideoTracks().find(t => t.readyState === 'live' && t.enabled);
      if (vt) { const v = recVideoFor(p.s); if (v.videoWidth) recFit(g, v, v.videoWidth, v.videoHeight, x + 4, y + 4, w - 8, h - 8, true); }
      g.font = '600 18px system-ui, sans-serif'; const tw = g.measureText(p.name).width;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x + 12, y + h - 40, tw + 16, 28); g.fillStyle = '#fff'; g.fillText(p.name, x + 20, y + h - 20);
    }
    g.fillStyle = '#e5484d'; g.beginPath(); g.arc(W - 26, 24, 8, 0, 7); g.fill();
  }
  function recFinish(msg) {
    const r = callRec; if (!r || !r.host) return; callRec = null;
    clearInterval(r.draw); clearTimeout(r.cap); clearTimeout(r.timer); sendAll({ t: 'recoff', id: r.id }, REC_PROTO); recBadge();
    if (msg) sysLine(msg, true);
    if (!r.mr) return;
    r.mr.onstop = async () => {
      try { r.stream.getTracks().forEach(t => t.stop()); r.ac && r.ac.close(); } catch (_) {}
      for (const v of recVideos.values()) { v.srcObject = null; } recVideos.clear();
      const blob = new Blob(r.chunks, { type: r.type.split(';')[0] }); if (!blob.size) return;
      const ext = /mp4/.test(r.type) ? 'mp4' : 'webm', dt = new Date(r.at), pad = n => String(n).padStart(2, '0');
      const show = r.bc && window.TelegrfBroadcast && TelegrfBroadcast.current() ? (TelegrfBroadcast.current().S.show || '').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 40) : '';
      const name = (show || (r.bc ? 'Telegrf broadcast' : 'Telegrf recording')) + ' ' + dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()) + ' ' + pad(dt.getHours()) + '-' + pad(dt.getMinutes()) + '.' + ext;
      if (NATIVE) { try { const s = await nativeSavePhoto({ name, blob }); note(T('Saved to {0}.', s.location || T('Downloads'))); } catch (_) { note(T("Couldn't save the recording."), 'warn'); } return; }
      const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 120000); note(T('Recording saved on this computer: "{0}". Keep it somewhere safe; it may show private details.', name), null, 12000);
    };
    try { r.mr.stop(); } catch (_) {}
  }
  let recTick = 0;
  function recBadge() {
    const on = !!(callRec && callRec.state === 'on'), b = $('#recbadge');
    b.hidden = !on; $('#mrec').classList.toggle('on', !!callRec); document.body.classList.toggle('recording', on);
    clearInterval(recTick); if (!on) return;
    const who = callRec.host ? T('You are recording') : T('{0} is recording', nameOf(callRec.by));
    const tick = () => { if (!callRec) return; const s = Math.floor((Date.now() - callRec.at) / 1000); $('#rectext').textContent = who + ' · ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    tick(); recTick = setInterval(tick, 1000);
  }

  // ======================= v89: scan with a phone =======================
  // On a computer: show a QR code. The phone that scans it opens a scanner page, takes pictures (an ID, a pay stub),
  // lets the person drag the four corners onto the paper's edges, straightens and cleans up the picture, and sends it
  // straight to this computer, which shows it in the call. On a phone that's in the call, the scanner opens right here.
  // The pictures go phone to computer only; nothing is uploaded.
  let scanSess = null;       // computer side: { secret, until, conn, pages, name }
  const SCAN_PIECE = 24000;
  const scanSecret = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b & 63]).join('');
  $('#docscan').addEventListener('click', () => { $('#docchoose').hidden = true; if (STT_PHONE) scannerOpen('local'); else scanQrOpen(); });
  function scanQrOpen() {
    if (!inSession) return;
    const base = (shareLink() || '').replace(/#.*$/, ''); if (!base || typeof QRCode === 'undefined') { note(T("Couldn't make the code. Check the internet connection."), 'warn'); return; }
    if (scanSess && scanSess.conn) { try { scanSess.conn.close(); } catch (_) {} }
    scanSess = { secret: scanSecret(), until: Date.now() + 30 * 60 * 1000, conn: null, parts: new Map(), pages: [] };
    const qr = $('#scanqr'); qr.innerHTML = '';
    qr.dataset.link = base + '#scan=' + myCode + '.' + scanSess.secret;
    new QRCode(qr, { text: base + '#scan=' + myCode + '.' + scanSess.secret, width: 220, height: 220, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    $('#scanstat').textContent = T('Waiting for your phone…'); $('#scansheet').hidden = false;
  }
  $('#scansheet').addEventListener('click', e => { if (e.target.id === 'scansheet' || e.target.closest('.xclose')) scanEnd(); });
  function scanEnd() { $('#scansheet').hidden = true; if (scanSess && scanSess.conn) { try { scanSess.conn.send(JSON.stringify({ t: 'sbye' })); scanSess.conn.close(); } catch (_) {} } scanSess = null; }
  // a phone dialled in with the code from the QR picture
  function gotScanConn(c) {
    const s = scanSess, k = c.metadata && c.metadata.k;
    if (!s || !inSession || Date.now() > s.until || typeof k !== 'string' || k !== s.secret || (s.conn && s.conn.open)) { c.on('open', () => setTimeout(() => c.close(), 300)); return; }
    s.conn = c;
    const send = m => { try { c.send(JSON.stringify(m)); } catch (_) {} };
    c.on('data', raw => {
      if (scanSess !== s) return; let m; try { m = JSON.parse(raw); } catch (_) { return; }
      if (m.t === 'shello') { send({ t: 'sok', name: meName() }); $('#scanstat').textContent = T('Phone connected. Take the pictures on your phone.'); }
      else if (m.t === 'spg') {
        const i = +m.i | 0, part = +m.k | 0, parts = +m.m | 0; if (i < 0 || i >= 20 || !(parts > 0 && parts <= 400 && part >= 0 && part < parts) || typeof m.d !== 'string') return;
        let r = s.parts.get(i); if (!r || r.n !== parts) { r = { n: parts, got: 0, d: new Array(parts) }; s.parts.set(i, r); }
        if (!r.d[part]) { r.d[part] = m.d; r.got++; }
        $('#scanstat').textContent = T('Receiving page {0}…', i + 1);
        if (r.got === r.n) { const u = r.d.join(''); s.parts.delete(i); if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u)) s.pages[i] = u; }
      } else if (m.t === 'sdone') {
        const pages = s.pages.filter(Boolean); s.pages = []; send({ t: 'sgot', n: pages.length }); if (!pages.length) return;
        const files = pages.map((u, i) => new File([b64bytes(u)], T('Scan') + ' ' + (i + 1) + '.jpg', { type: 'image/jpeg' }));
        $('#scansheet').hidden = true; note(T('Got {0} scanned pages from your phone.', pages.length));
        docFrom(files, false, T('Scanned document'), true);
      }
    });
    c.on('close', () => { if (scanSess === s) { s.conn = null; if (!$('#scansheet').hidden) $('#scanstat').textContent = T('Phone disconnected. Scan the code again to reconnect.'); } });
  }

  // ---- the scanner itself (on the phone)
  const SC = { mode: '', conn: null, pages: [], img: null, corners: null, busy: false };
  function scannerOpen(mode) {
    SC.mode = mode; SC.pages = []; SC.img = null; $('#scanner').hidden = false; document.body.classList.add('scanning');
    $('#sc-close').hidden = mode !== 'local'; scStep('shoot');
    $('#sc-head').textContent = mode === 'local' ? T('Scan a document') : T('Telegrf scanner');
  }
  function scannerClose() { $('#scanner').hidden = true; document.body.classList.remove('scanning'); SC.img = null; SC.pages = []; }
  $('#sc-close').addEventListener('click', scannerClose);
  function scStep(st) {
    for (const id of ['shoot', 'adjust', 'pages', 'wait', 'sent']) $('#sc-' + id).hidden = id !== st;
    if (st === 'pages') scThumbs();
  }
  const scPick = $('#sc-file');
  $('#sc-take').addEventListener('click', () => scPick.click());
  $('#sc-more').addEventListener('click', () => scPick.click());
  scPick.addEventListener('change', async () => {
    const f = scPick.files && scPick.files[0]; scPick.value = ''; if (!f) return;
    let bmp; try { bmp = await createImageBitmap(f); } catch (_) { scSay(T("Couldn't open that photo. Try another one.")); return; }
    const sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    SC.img = c; const w = c.width, h = c.height, m = 0.08;
    SC.corners = [[w * m, h * m], [w * (1 - m), h * m], [w * (1 - m), h * (1 - m)], [w * m, h * (1 - m)]];
    $('#sc-img').src = c.toDataURL('image/jpeg', 0.85); scStep('adjust'); requestAnimationFrame(scDrawQuad);
  });
  function scSay(t) { $('#sc-msg').textContent = t || ''; }
  // dragging the corners
  const scBox = $('#sc-stage'), scHandles = [...document.querySelectorAll('.sc-h')];
  function scGeom() { const r = $('#sc-img').getBoundingClientRect(), b = scBox.getBoundingClientRect(); return { x: r.left - b.left, y: r.top - b.top, s: r.width / SC.img.width }; }
  function scDrawQuad() {
    if (!SC.img) return; const g = scGeom(), pts = SC.corners.map(([x, y]) => [g.x + x * g.s, g.y + y * g.s]);
    scHandles.forEach((h, i) => { h.style.left = pts[i][0] + 'px'; h.style.top = pts[i][1] + 'px'; });
    $('#sc-quad').setAttribute('points', pts.map(p => p.join(',')).join(' '));
  }
  addEventListener('resize', () => { if (!$('#sc-adjust').hidden) scDrawQuad(); });
  scHandles.forEach((h, i) => {
    let drag = false;
    h.addEventListener('pointerdown', e => { e.preventDefault(); drag = true; try { h.setPointerCapture(e.pointerId); } catch (_) {} });
    h.addEventListener('pointermove', e => {
      if (!drag) return; const g = scGeom(), b = scBox.getBoundingClientRect();
      SC.corners[i] = [Math.max(0, Math.min(SC.img.width, (e.clientX - b.left - g.x) / g.s)), Math.max(0, Math.min(SC.img.height, (e.clientY - b.top - g.y) / g.s))]; scDrawQuad();
    });
    const up = () => { drag = false; }; h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  $('#sc-retake').addEventListener('click', () => scPick.click());
  $('#sc-use').addEventListener('click', () => {
    if (!SC.img || SC.busy) return; SC.busy = true; $('#sc-use').disabled = true;
    setTimeout(() => { try { SC.pages.push(scFlatten(SC.img, SC.corners)); } catch (_) { scSay(T("Couldn't straighten that picture. Try again.")); } SC.busy = false; $('#sc-use').disabled = false; SC.img = null; scStep('pages'); }, 30);
  });
  // straighten: map the four corners onto a flat rectangle, then even out the light so it looks scanned
  function scFlatten(src, q) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    let W = (d(q[0], q[1]) + d(q[3], q[2])) / 2, H = (d(q[0], q[3]) + d(q[1], q[2])) / 2;
    const sc = Math.min(1, 1800 / Math.max(W, H)); W = Math.max(50, Math.round(W * sc)); H = Math.max(50, Math.round(H * sc));
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let a, b, c, e, f, g0, h0, i0 = 0; let G = 0, Hh = 0;
    if (Math.abs(dx3) < 1e-6 && Math.abs(dy3) < 1e-6) { a = x1 - x0; b = x3 - x0; c = x0; e = y1 - y0; f = y3 - y0; g0 = y0; }
    else { const den = dx1 * dy2 - dx2 * dy1; G = (dx3 * dy2 - dx2 * dy3) / den; Hh = (dx1 * dy3 - dx3 * dy1) / den; a = x1 - x0 + G * x1; b = x3 - x0 + Hh * x3; c = x0; e = y1 - y0 + G * y1; f = y3 - y0 + Hh * y3; g0 = y0; }
    const sw = src.width, sh = src.height, sd = src.getContext('2d').getImageData(0, 0, sw, sh).data;
    const out = document.createElement('canvas'); out.width = W; out.height = H; const og = out.getContext('2d'), od = og.createImageData(W, H), o = od.data;
    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H;
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W, z = G * u + Hh * v + 1, sx = (a * u + b * v + c) / z - 0.5, sy = (e * u + f * v + g0) / z - 0.5;
        const ix = Math.max(0, Math.min(sw - 2, Math.floor(sx))), iy = Math.max(0, Math.min(sh - 2, Math.floor(sy))), fx = Math.min(1, Math.max(0, sx - ix)), fy = Math.min(1, Math.max(0, sy - iy));
        const p = (iy * sw + ix) * 4, p2 = p + sw * 4, k = (y * W + x) * 4;
        for (let ch = 0; ch < 3; ch++) o[k + ch] = (sd[p + ch] * (1 - fx) + sd[p + 4 + ch] * fx) * (1 - fy) + (sd[p2 + ch] * (1 - fx) + sd[p2 + 4 + ch] * fx) * fy;
        o[k + 3] = 255;
      }
    }
    // gentle "scanned" look: stretch the light so paper is near white and ink is dark
    const hist = new Uint32Array(256); for (let k = 0; k < o.length; k += 16) hist[(o[k] * 0.3 + o[k + 1] * 0.59 + o[k + 2] * 0.11) | 0]++;
    const tot = o.length / 16; let lo = 0, hi = 255, acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > tot * 0.01) { lo = i; break; } }
    acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > tot * 0.04) { hi = i; break; } }
    if (hi - lo > 40) { const s2 = 255 / (hi - lo); for (let k = 0; k < o.length; k += 4) for (let ch = 0; ch < 3; ch++) o[k + ch] = Math.max(0, Math.min(255, (o[k + ch] - lo) * s2)); }
    og.putImageData(od, 0, 0);
    return out.toDataURL('image/jpeg', 0.85);
  }
  function scThumbs() {
    const box = $('#sc-thumbs'); box.innerHTML = '';
    SC.pages.forEach((u, i) => {
      const w = el('div', 'sc-thumb'), im = document.createElement('img'); im.src = u; im.alt = T('Page {0}', i + 1);
      const x = el('button', 'sc-del', '×'); x.type = 'button'; x.setAttribute('aria-label', T('Remove page {0}', i + 1)); x.addEventListener('click', () => { SC.pages.splice(i, 1); scThumbs(); });
      w.append(im, x); box.append(w);
    });
    $('#sc-count').textContent = SC.pages.length === 1 ? T('1 page') : T('{0} pages', SC.pages.length);
    $('#sc-send').disabled = !SC.pages.length; $('#sc-send').textContent = SC.mode === 'local' ? T('Show in the call') : T('Send to computer');
  }
  $('#sc-send').addEventListener('click', async () => {
    const pages = SC.pages.slice(); if (!pages.length) return;
    if (SC.mode === 'local') { scannerClose(); docFrom(pages.map((u, i) => new File([b64bytes(u)], T('Scan') + ' ' + (i + 1) + '.jpg', { type: 'image/jpeg' })), false, T('Scanned document'), true); return; }
    const c = SC.conn; if (!c || !c.open) { scSay(T('Lost the connection to the computer. Scan the code on the computer again.')); return; }
    scStep('wait'); $('#sc-waittext').textContent = T('Sending…');
    for (let i = 0; i < pages.length; i++) {
      const u = pages[i], n = Math.ceil(u.length / SCAN_PIECE);
      for (let k = 0; k < n; k++) {
        for (let t = 0; t < 600 && c.dataChannel && c.dataChannel.bufferedAmount > 512 * 1024; t++) await new Promise(r => setTimeout(r, 25));
        c.send(JSON.stringify({ t: 'spg', i, k, m: n, d: u.slice(k * SCAN_PIECE, (k + 1) * SCAN_PIECE) }));
      }
      $('#sc-waittext').textContent = T('Sending page {0} of {1}…', i + 1, pages.length);
    }
    c.send(JSON.stringify({ t: 'sdone', n: pages.length }));
  });
  $('#sc-again').addEventListener('click', () => { SC.pages = []; scStep('shoot'); });
  // the phone side of a QR link
  async function scannerLink(code, secret) {
    scannerOpen('link'); scStep('wait'); $('#sc-waittext').textContent = T('Connecting to your computer…');
    if (typeof Peer === 'undefined') { $('#sc-waittext').textContent = T("Telegrf couldn't load. Check your internet connection and reload."); return; }
    try { await fetchIce(); } catch (_) {}
    const me = new Peer(PREFIX + 's' + scanSecret().replace(/[^A-Za-z0-9]/g, '').slice(0, 12).toLowerCase(), Object.assign({ debug: 0, config: { iceServers } }, CFG.PEER_SERVER || {}));
    let ok = false;
    const fail = t => { if (!ok) $('#sc-waittext').textContent = t; };
    setTimeout(() => fail(T("Couldn't reach the computer. Make sure the call is still open there, then scan the code again.")), 25000);
    me.on('error', () => fail(T("Couldn't reach the computer. Make sure the call is still open there, then scan the code again.")));
    me.on('open', () => {
      const c = me.connect(PREFIX + code, { reliable: true, serialization: 'raw', metadata: { cher: 'scan', k: secret } });
      SC.conn = c;
      c.on('open', () => c.send(JSON.stringify({ t: 'shello' })));
      c.on('data', raw => {
        let m; try { m = JSON.parse(raw); } catch (_) { return; }
        if (m.t === 'sok') { ok = true; $('#sc-to').textContent = T('Connected to {0}. Pictures go straight to that computer.', clean(m.name, 40) || T('your computer')); scStep('shoot'); }
        else if (m.t === 'sgot') { scStep('sent'); SC.pages = []; }
        else if (m.t === 'sbye') { scStep('wait'); $('#sc-waittext').textContent = T('The computer closed the scanner. You can close this page.'); }
      });
      c.on('close', () => { if (!$('#sc-sent').hidden) return; scStep('wait'); $('#sc-waittext').textContent = T('Disconnected from the computer. Scan the code again to reconnect.'); });
    });
  }
  $('#capclose').addEventListener('click', () => setCaptions(false));
  $('#atttype').hidden = !STT_OK;
  $('#atttype').addEventListener('click', () => { $('#attmenu').hidden = true; talkToType(); });
  document.querySelector('.composer .attach').addEventListener('click', e => { if (dictating) { e.preventDefault(); e.stopPropagation(); dictating.stop(); } }, true);

  // ---------- the call screen: one big tile, or a grid for a group ----------
  const PERSON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
  function fillInitials(el, user) {
    el.textContent = '';
    const letters = user ? initialsOf(user) : '';
    if (letters) { const sp = document.createElement('span'); sp.textContent = letters; el.append(sp); }
    else el.innerHTML = PERSON_SVG;
  }
  function tileOf(L) {
    if (!isGroup()) return $('#stage');
    return document.querySelector('.tile[data-id="' + CSS.escape(L.id) + '"]') || $('#stage');
  }
  function renderStage() {
    const ms = members(), group = ms.length > 1;
    $('#stage').hidden = group; $('#tiles').hidden = !group;
    $('#stage').classList.toggle('talking', !group && !!(ms[0] && ms[0].talking));
    $('#talkbadge').hidden = group || !(ms[0] && ms[0].talking);
    if (!group) {
      const L = ms[0] || null;
      const dev = L && L.dev && L.dev !== 'device' ? T(L.dev) : '';
      const name = (L && L.biz && L.biz.n) || (L && L.user) || dev || T('Connected');
      $('#theirname').textContent = name;
      $('#theirdevice').textContent = bizSub(L) || (L && L.user && dev ? dev : '');
      const ph = $('#theirphoto');
      if (L && L.photo) { ph.src = L.photo; ph.alt = name; ph.hidden = false; } else { ph.hidden = true; ph.removeAttribute('src'); }
      const ini = $('#theirinitials'); ini.hidden = !!(L && L.photo); fillInitials(ini, L && L.user);
      syncVideo(); renderVideo();
      return;
    }
    const grid = $('#tiles');
    const n = ms.length + 1;
    grid.className = 'tiles n' + Math.min(n, MAX_PEOPLE);
    setTimeout(() => { try { classTiles(grid); } catch (_) {} }, 0);
    const want = ms.map(L => L.id).concat(['me']);
    // Keep existing tiles (so animations aren't cut short); add and remove as people come and go.
    for (const el of [...grid.children]) if (!want.includes(el.dataset.id)) el.remove();
    want.forEach((id, i) => {
      let el = grid.querySelector('.tile[data-id="' + CSS.escape(id) + '"]');
      if (!el) {
        el = document.createElement('div'); el.className = 'tile'; el.dataset.id = id;
        el.innerHTML = '<img alt="" hidden><div class="initials" aria-hidden="true"></div><span class="badge talkbadge" hidden>Talking</span><span class="badge langchip" hidden></span><span class="tname"></span>';
        if (id === 'me') el.classList.add('me');
      }
      if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i] || null);
      const L = id === 'me' ? null : links.get(id);
      const photo = L ? L.photo : myPhoto, user = L ? L.user : myName.trim();
      const img = el.querySelector('img');
      if (photo) { if (img.getAttribute('src') !== photo) img.src = photo; img.hidden = false; img.alt = L ? nameOf(L) : T('You'); } else { img.hidden = true; img.removeAttribute('src'); }
      const ini = el.querySelector('.initials'); ini.hidden = !!photo; fillInitials(ini, user);
      el.querySelector('.tname').textContent = L ? nameOf(L) + (L.relinking ? ' · ' + T('reconnecting') : '') : T('You');
      const talking = L ? L.talking : !!talk;
      el.classList.toggle('talking', talking); el.querySelector('.talkbadge').hidden = !talking;
      el.classList.toggle('away', !!(L && (L.relinking || L.away)));
      const from = L && translating(L), chip = el.querySelector('.langchip');
      chip.hidden = !from; if (from) chip.textContent = from.replace(/-.*/, '').toUpperCase();
    });
    syncVideo(); renderVideo();
  }
  // ---------- video (1-to-1, or a group of up to 4) ----------
  // Straight between the phones, like the walkie-talkie: in a group every phone sends its camera to every other.
  // Whoever taps Video turns their own camera on; the others see and hear them and choose: their camera too,
  // just audio, or decline. Nobody's camera turns on by itself. During video the sound is open (mute button).
  const VID_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCRtpSender);
  let VID_MAX = 4;     // people in a video call, counting yourself (10 in class mode)
  let vid = null;      // { local, cam, mic, facing, joined, placeholder, starter, peers: Map(id -> { L, call, remote }) }
  const vidOkWith = ms => ms.length >= 1 && ms.length <= VID_MAX - 1 && (ms.length === 1 ? ms[0].proto >= 13 : ms.every(L => L.proto >= 15));
  const videoReady = () => { const ms = members(); return VID_OK && flags.video && !act && vidOkWith(ms) && ms.every(live) && !!peer && peer.open; };
  function blankVideoTrack() {
    const c = document.createElement('canvas'); c.width = 16; c.height = 12;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 16, 12);
    const st = c.captureStream ? c.captureStream(1) : null;
    const t = st && st.getVideoTracks()[0];
    if (t) { c._keep = setInterval(() => g.fillRect(0, 0, 16, 12), 1000); t.addEventListener('ended', () => clearInterval(c._keep)); }
    return t || null;
  }
  function quietAudioTrack() { const ac = audioCtx(); return ac ? ac.createMediaStreamDestination().stream.getAudioTracks()[0] : null; }
  // v103: fit the other person's video to its box without cutting their face off. A computer webcam is wide and
  // a phone screen is tall: filling the screen showed only a quarter of the picture. Now at most about a quarter
  // is trimmed; the rest of the space gets a soft blurred copy of the picture (like FaceTime and WhatsApp).
  const FIT_MAX = 1.33, VFIT_SEL = '#theirvideo, #actvideo, .tile video';
  const vfitRO = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { for (const e of es) for (const v of e.target.querySelectorAll(':scope > video')) vfit(v); }) : null;
  function vfitOff(v) {
    v.classList.remove('vfit'); for (const k of ['width', 'height', 'left', 'top']) v.style[k] = '';
    if (v.parentElement) v.parentElement.classList.remove('vfitbox');
    if (v._vbg) { v._vbg.remove(); v._vbg = null; }
  }
  function vfit(v) {
    if (!v || !v.matches || !v.matches(VFIT_SEL)) return;
    // a broadcast shows its whole frame: its banners and ticker sit at the edges
    if (v.id === 'actvideo' && document.body.matches('.bcasting, .bcwatch')) { vfitOff(v); return; }
    const box = v.parentElement;
    if (!box || v.classList.contains('screen') || !v.srcObject || !v.videoWidth || !v.videoHeight) { vfitOff(v); return; }
    if (vfitRO && !box._vfitObs) { box._vfitObs = 1; vfitRO.observe(box); }
    const bw = box.clientWidth, bh = box.clientHeight; if (!bw || !bh) return;
    const va = v.videoWidth / v.videoHeight, ba = bw / bh, ratio = Math.max(va / ba, ba / va);
    if (ratio < 1.03) { vfitOff(v); return; }
    const k = Math.min(ratio, FIT_MAX), off = (k - 1) * 100, tall = va < ba;
    v.classList.add('vfit');
    // a tall picture in a wide box: trim more from the bottom than the top, where faces are
    if (tall) Object.assign(v.style, { width: '100%', left: '0%', height: k * 100 + '%', top: -off * 0.3 + '%' });
    else Object.assign(v.style, { height: '100%', top: '0%', width: k * 100 + '%', left: -off / 2 + '%' });
    const bars = ratio > FIT_MAX + 0.02;
    if (bars) {
      let g = v._vbg; if (!g) { g = v._vbg = document.createElement('canvas'); g.className = 'vbg'; g.width = 24; g.height = 24; g.setAttribute('aria-hidden', 'true'); }
      if (g.parentElement !== box) box.insertBefore(g, v);
    } else if (v._vbg) { v._vbg.remove(); v._vbg = null; }
    box.classList.toggle('vfitbox', bars && !v.hidden);
  }
  // keep the blurred backgrounds up to date (a tiny picture, twice a second)
  setInterval(() => {
    for (const v of document.querySelectorAll('video.vfit')) {
      const g = v._vbg; if (!g) continue; g.hidden = v.hidden || getComputedStyle(v).display === 'none';
      if (g.hidden || v.readyState < 2) continue;
      try { g.getContext('2d').drawImage(v, 0, 0, g.width, g.height); } catch (_) {}
    }
  }, 500);
  document.addEventListener('loadedmetadata', e => vfit(e.target), true);
  document.addEventListener('resize', e => { if (e.target && e.target.tagName === 'VIDEO') vfit(e.target); }, true);
  window.addEventListener('resize', () => document.querySelectorAll(VFIT_SEL).forEach(vfit));
  setInterval(() => document.querySelectorAll(VFIT_SEL).forEach(v => { if (v.srcObject && v.videoWidth && !v.hidden) vfit(v); else if (v.classList.contains('vfit') && !v.srcObject) vfitOff(v); }), 2000);
  const camConstraints = facing => ({ facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } });
  // Every camera picture goes through the effects engine, so effects can be switched on mid-call.
  const FX = window.TelegrfFX && window.TelegrfFX.ok ? window.TelegrfFX : null;
  function fxCam(s) {
    if (s && noteMedia) note('');  // the camera works now, so the old warning is out of date
    if (!FX || !s) return voiceStream(s);
    const t = s.getVideoTracks()[0]; if (!t) return voiceStream(s);
    const w = FX.wrap(t); if (w && w !== t) { s.removeTrack(t); s.addTrack(w); }
    return voiceStream(s);
  }
  function mediaError(e, cam) {
    note(e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
      ? (cam ? T('Telegrf needs permission to use the camera. Allow it in your browser or phone settings, then try again.') : T('Telegrf needs permission to use the microphone. Allow it in your browser or phone settings, then try again.'))
      : e && e.name === 'NotFoundError' ? (cam ? T('No camera was found on this device.') : T('No microphone was found on this device.'))
      : cam ? T("Couldn't start the camera. Another app may be using it.") : T("Couldn't start the microphone. Another app may be using it."), 'warn', 10000);
    noteMedia = true;
  }
  const AUDIO_C = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  // The senders of one kind (audio/video) on a media call.
  function callSender(call, kind) {
    try { const pc = call && call.peerConnection; return pc ? pc.getSenders().find(x => (x.track && x.track.kind === kind) || (!x.track && pc.getTransceivers().some(tr => tr.sender === x && tr.receiver.track && tr.receiver.track.kind === kind))) || null : null; } catch (_) { return null; }
  }
  function vidCalls() { return vid ? [...vid.peers.values()].map(p => p.call).filter(Boolean) : []; }
  async function replaceAll(kind, track) { if (kind === 'video') track = sendable(track); await Promise.all(vidCalls().map(c => { const s = callSender(c, kind); return s ? s.replaceTrack(track).then(() => tuneSender(s), () => {}) : null; })); }
  // v118: with no effect on, the other person gets the camera's own video, not the copy redrawn by the effects
  // layer. Redrawing every frame was too much for some Android phones (OnePlus Open in Chrome), which then sent
  // small, blurry video. The redrawn copy is only sent while an effect is actually on.
  const fxIdle = () => !FX || !FX.current || FX.current === 'none';
  const sendable = t => (t && t._fxPipe && fxIdle()) ? t._fxPipe.track : t;
  function tuneSender(s) {
    try {
      if (!s || !s.track || s.track.kind !== 'video' || !s.getParameters) return;
      const prm = s.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
      let change = false;
      // keep faces sharp: when the connection is tight, drop a few frames before dropping to a blurry size
      if (prm.degradationPreference !== 'balanced') { prm.degradationPreference = 'balanced'; change = true; }
      // one-on-one video can use up to 2.5 Mbps when the connection allows it (class mode sets its own limits)
      const e = prm.encodings[0];
      if (!cls && members().length <= 1 && e.maxBitrate !== 2500000) { e.maxBitrate = 2500000; change = true; }
      if (change) s.setParameters(prm).catch(() => {});
    } catch (_) {}
  }
  // v118: tap the status at the top during a call to see what each side is really sending and receiving
  let vqTimer = 0; const vqLast = new Map();
  function vqToggle(force) {
    let box = $('#vqbox');
    const open = force != null ? force : !box;
    if (!open) { if (box) box.remove(); clearInterval(vqTimer); vqTimer = 0; vqLast.clear(); return; }
    if (box) return;
    box = document.createElement('div'); box.id = 'vqbox'; box.className = 'vqbox'; box.setAttribute('role', 'status');
    const x = document.createElement('button'); x.type = 'button'; x.className = 'vqx'; x.textContent = '✕'; x.setAttribute('aria-label', T('Close')); x.onclick = () => vqToggle(false);
    const body = document.createElement('div'); body.className = 'vqbody';
    box.append(x, body); $('#session').append(box);
    const tick = () => vqFill(body).catch(() => {});
    tick(); vqTimer = setInterval(tick, 1000);
  }
  async function vqFill(body) {
    const rows = [];
    const L1 = members()[0];
    if (L1 && L1.route) rows.push(['', T('Connection'), T(L1.route)]);
    const calls = vid ? vidCalls() : act && act.calls ? [...act.calls.values()] : [];
    if (!calls.length) rows.push(['', T('Video quality'), T('No video right now')]);
    for (const c of calls.slice(0, 4)) {
      const pc = c.peerConnection; if (!pc) continue;
      const st = await pc.getStats(); const now = performance.now();
      const one = (r, dir) => {
        const key = c.peer + dir, bytes = dir === 'out' ? r.bytesSent : r.bytesReceived, prev = vqLast.get(key);
        vqLast.set(key, { b: bytes, t: now });
        const kbps = prev && now > prev.t ? Math.round((bytes - prev.b) * 8 / (now - prev.t)) : 0;
        const codec = r.codecId && st.get(r.codecId) ? String(st.get(r.codecId).mimeType || '').replace(/^video\//, '') : '';
        if (r.frameWidth && r.frameWidth <= 32) return T('Camera off');
        const size = r.frameWidth ? r.frameWidth + '×' + r.frameHeight : '—';
        const fps = r.framesPerSecond ? Math.round(r.framesPerSecond) + ' fps' : '';
        const rate = kbps ? (kbps >= 1000 ? (kbps / 1000).toFixed(1) + ' Mbps' : kbps + ' kbps') : '';
        let why = '';
        if (dir === 'out' && r.qualityLimitationReason === 'cpu') why = T("held back by this phone's processor");
        else if (dir === 'out' && r.qualityLimitationReason === 'bandwidth') why = T('held back by the connection');
        return [size, fps, rate, codec].filter(Boolean).join(' · ') + (why ? ' — ' + why : '');
      };
      st.forEach(r => {
        if (r.kind !== 'video') return;
        if (r.type === 'outbound-rtp' && (r.bytesSent || r.frameWidth)) rows.push(['out', T('You send'), one(r, 'out')]);
        if (r.type === 'inbound-rtp' && (r.bytesReceived || r.frameWidth)) rows.push(['in', calls.length > 1 ? T('From {0}', nameOf(links.get(c.peer) || {})) : T('You receive'), one(r, 'in')]);
      });
    }
    body.textContent = '';
    for (const [k, a, b] of rows) { const d = document.createElement('div'); d.className = 'vqrow ' + k; const s1 = document.createElement('b'); s1.textContent = a; const s2 = document.createElement('span'); s2.textContent = b; d.append(s1, s2); body.append(d); }
  }
  { const sp = $('#sesspill');
    if (sp) { sp.addEventListener('click', () => vqToggle()); sp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); vqToggle(); } }); } }
  async function fxRoute() {
    const route = async (calls, stream) => {
      const w = stream && stream.getVideoTracks()[0]; if (!w || w.readyState === 'ended') return;
      const want = sendable(w);
      for (const c of calls) { const sd = callSender(c, 'video'); if (!sd) continue; if (sd.track !== want) await sd.replaceTrack(want).catch(() => {}); tuneSender(sd); }
    };
    if (vid && vid.local && vid.cam) await route(vidCalls(), vid.local);
    if (act && act.host && act.local && act.calls) await route([...act.calls.values()], act.local);
  }
  function sendVidState() { if (!vid) return; for (const L of members()) if (L.proto >= 13) { const p = vpeer(L); sendTo(L, { t: 'vid', cam: vid.cam && !(p && p.netPaused) ? 1 : 0, mic: vid.mic ? 1 : 0 }); } }
  const vpeer = L => vid && vid.peers.get(L.id);

  function callPeer(L) {
    if (!vid || !peer || !peer.open || vid.peers.has(L.id)) return;
    let call = null;
    try { call = pcFor(L).call(L.id, vid.local, { metadata: vid.cam ? { cher: 'video' } : { cher: 'video', voice: 1 } }); } catch (_) {}
    if (call) { setupVideoCall(L, call); sendTo(L, { t: 'vid', cam: vid.cam ? 1 : 0, mic: vid.mic ? 1 : 0 }); }
  }
  // Make sure everyone in the call has a video link with us (people who join a group while video is on, too).
  function meshVideo() {
    if (!vid) return;
    for (const L of members()) if (live(L) && !vid.peers.has(L.id) && (L.proto >= 15 || members().length === 1)) callPeer(L);
  }
  // v123: voice calls. withCam false starts the same call with only the microphone; a blank picture stands in for
  // the camera, so anyone can still turn theirs on later without the call starting over.
  async function startVideo(withCam = true) {
    if (vid || !videoReady()) return;
    unlockAudio();
    let local;
    try { local = await navigator.mediaDevices.getUserMedia({ video: withCam ? camConstraints('user') : false, audio: AUDIO_C }); if (withCam) local = fxCam(local); }
    catch (e) { mediaError(e, withCam); return; }
    if (!withCam) { const b = blankVideoTrack(); if (b) local.addTrack(b); }
    if (vid && !vid.joined) { joinVideo(withCam, local); return; }   // they started it at the same moment: join theirs
    if (vid || !videoReady()) { local.getTracks().forEach(t => t.stop()); return; }
    if (talk) stopTalk();
    vid = { local, cam: withCam, mic: true, facing: 'user', joined: true, starter: null, voice: !withCam, peers: new Map() };
    for (const L of members()) L.vcam = L.vmic = false;
    meshVideo();
    if (!vid.peers.size) { endVideo(false, T("Couldn't start video. Try again.")); return; }
    sendVidState();
    sysLine(withCam ? T('You started video.') : T('You started a voice call.'), true);
    renderVideo(); setTalkUI();
  }
  function gotVideoCall(L, call) {
    if (act || !flags.video || !vidOkWith(members())) { try { call.close(); } catch (_) {} return; }
    const had = vpeer(L);
    if (had && had.call && had.call !== call) {                 // both called each other at once: keep one call
      if (myIdFor(L) < L.id) { try { call.close(); } catch (_) {} return; }
      const old = had.call; had.call = null; vid.peers.delete(L.id); try { old.close(); } catch (_) {}
    }
    let fresh = false;
    if (!vid) {
      const v = blankVideoTrack(), a = quietAudioTrack();
      const voice = !!(call.metadata && call.metadata.voice);
      vid = { local: new MediaStream([a, v].filter(Boolean)), cam: false, mic: false, facing: 'user', joined: false, placeholder: true, starter: L, voice, peers: new Map() };
      for (const M of members()) { M.vcam = M === L && !voice; M.vmic = M === L; }
      if (talk) stopTalk();
      sysLine(voice ? T('{0} started a voice call.', nameOf(L)) : T('{0} started video.', nameOf(L)), true);
      buzz([60, 40, 60]); playSound(TEXT_SOUND, vol('text'));
      fresh = true;
    }
    if (L.vcam == null) L.vcam = false;
    call.answer(vid.local);
    setupVideoCall(L, call);
    sendTo(L, { t: 'vid', cam: vid.cam ? 1 : 0, mic: vid.mic ? 1 : 0 });
    if (fresh) meshVideo();
    renderVideo(); setTalkUI();
  }
  function setupVideoCall(L, call) {
    const p = { L, call, remote: null };
    vid.peers.set(L.id, p);
    for (const ms of [400, 1500, 4000]) setTimeout(() => { if (vid && vid.peers.get(L.id) === p) fxRoute(); }, ms);
    call.on('stream', s => {
      if (!vid || vid.peers.get(L.id) !== p) return;
      p.remote = s;
      renderVideo();
      const v = videoFor(L); if (v) v.play().then(() => { $('#soundon').hidden = true; }).catch(() => { $('#soundon').hidden = false; });
    });
    call.on('close', () => {
      if (!vid || vid.peers.get(L.id) !== p) return;
      vid.peers.delete(L.id); renderVideo();
      // The other side may be about to call back (two calls crossed); only end if nobody is left after a moment.
      setTimeout(() => { if (vid && !vid.peers.size) endVideo(false, T('Video ended.')); }, 1500);
    });
    call.on('error', () => {});
  }
  // The person accepted: with camera (true) or just audio (false).
  async function joinVideo(withCam, given) {
    if (!vid || vid.joined) { if (given) given.getTracks().forEach(t => t.stop()); return; }
    unlockAudio(); document.querySelectorAll('video.rv').forEach(v => v.play().catch(() => {})); $('#theirvideo').play().catch(() => {});
    let s = given;
    if (!s) {
      try { s = fxCam(await navigator.mediaDevices.getUserMedia({ video: withCam ? camConstraints('user') : false, audio: AUDIO_C })); }
      catch (e) { mediaError(e, withCam); if (withCam) return joinVideo(false); return; }
    }
    if (!vid) { s.getTracks().forEach(t => t.stop()); return; }
    const mic = s.getAudioTracks()[0], cam = s.getVideoTracks()[0];
    if (mic) await replaceAll('audio', mic);
    if (cam) await replaceAll('video', cam);
    const old = vid.local; vid.local = new MediaStream([mic, cam || old.getVideoTracks()[0]].filter(Boolean));
    if (old) old.getAudioTracks().forEach(t => t.stop());
    vid.placeholder = false; vid.joined = true; vid.cam = !!cam; vid.mic = !!mic;
    sendVidState(); renderVideo(); setTalkUI();
  }
  // ----- weak connection: pause your video so the voice keeps going, bring it back when things improve -----
  // Each phone watches its own connection to each person (how much it can send, how much is lost, how long a
  // round trip takes). Only this phone's outgoing video is paused; the camera stays on, so nothing restarts.
  async function linkHealth(p) {
    const f = window.__cherFakeNet; if (f) return f;          // automated tests only
    const pc = p.call && p.call.peerConnection; if (!pc) return null;
    let bitrate = 0, rtt = 0, loss = 0;
    try {
      const st = await pc.getStats();
      st.forEach(r => {
        if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) { if (r.availableOutgoingBitrate) bitrate = r.availableOutgoingBitrate; if (r.currentRoundTripTime) rtt = Math.max(rtt, r.currentRoundTripTime); }
        if (r.type === 'remote-inbound-rtp') { if (r.fractionLost != null) loss = Math.max(loss, r.fractionLost); if (r.roundTripTime) rtt = Math.max(rtt, r.roundTripTime); }
      });
    } catch (_) { return null; }
    return { bitrate, rtt, loss };
  }
  async function setVideoSending(p, on) {
    const s = callSender(p.call, 'video'); if (!s || !s.getParameters) return;
    try { const prm = s.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}]; prm.encodings.forEach(e => { e.active = on; }); await s.setParameters(prm); } catch (_) {}
    if (p.L) sendTo(p.L, { t: 'vid', cam: on && vid && vid.cam ? 1 : 0, mic: vid && vid.mic ? 1 : 0, weak: on ? undefined : 1, back: on ? 1 : undefined });
  }
  setInterval(async () => {
    if (!vid || !vid.joined || !vid.cam) return;
    for (const p of vid.peers.values()) {
      const h = await linkHealth(p); if (!h || !vid) continue;
      const bad = (h.bitrate && h.bitrate < 120000) || h.loss > 0.15 || h.rtt > 1.0;
      const good = (!h.bitrate || h.bitrate > 300000) && h.loss < 0.04 && h.rtt < 0.45;
      p.badN = bad ? (p.badN || 0) + 1 : 0; p.goodN = good ? (p.goodN || 0) + 1 : 0;
      if (!p.netPaused && p.badN >= 3) {
        p.netPaused = true; p.goodN = 0; p.retryAfter = Math.min(8 * (p.pauses = (p.pauses || 0) + 1), 32);   // wait longer each time it has to pause
        await setVideoSending(p, false);
        sysLine(T('Weak connection: your video is paused so the call keeps going. It comes back when the connection improves.'), true);
      } else if (p.netPaused && p.goodN >= p.retryAfter) {
        p.netPaused = false; p.badN = 0;
        await setVideoSending(p, true);
        sysLine(T('Connection is better: your video is back.'), true);
      }
    }
  }, 2000);
  function clearNetPause() { if (vid) for (const p of vid.peers.values()) if (p.netPaused) { p.netPaused = false; p.badN = p.goodN = 0; setVideoSending(p, true); } }

  async function toggleCam() {
    if (!vid || !vid.joined) return;
    clearNetPause();   // turning the camera off or on yourself always wins
    if (vid.cam) {
      const blank = blankVideoTrack();
      await replaceAll('video', blank);
      vid.local.getVideoTracks().forEach(t => { t.stop(); vid.local.removeTrack(t); });
      if (blank) vid.local.addTrack(blank);
      vid.cam = false; fxOff();
    } else {
      let s; try { s = fxCam(await navigator.mediaDevices.getUserMedia({ video: camConstraints(vid.facing) })); } catch (e) { mediaError(e, true); return; }
      if (!vid) { s.getTracks().forEach(t => t.stop()); return; }
      const cam = s.getVideoTracks()[0];
      await replaceAll('video', cam);
      vid.local.getVideoTracks().forEach(t => { t.stop(); vid.local.removeTrack(t); });
      vid.local.addTrack(cam); vid.cam = true;
    }
    sendVidState(); renderVideo();
  }
  function toggleMic() {
    if (!vid || !vid.joined) return;
    const t = vid.local.getAudioTracks()[0]; if (!t) return;
    vid.mic = !vid.mic; t.enabled = vid.mic;
    sendVidState(); renderVideo();
  }
  // v104: open the other camera. Many Android phones (Samsung Galaxy S25 and S26 among them) can't open a second
  // camera while one is on, so the old way (open the new one, then close the old one) failed there. Try that first
  // (no gap in the picture where it works); if it fails or hands back the same camera, close the current camera and try
  // again; if that fails too, reopen the camera that was on. Returns { s, facing } or null.
  async function openOtherCam(facing, oldFacing, current, extra) {
    const gum = c => navigator.mediaDevices.getUserMedia(Object.assign({ video: c }, extra || {}));
    const okFacing = s => { const t = s.getVideoTracks()[0], f = t && t.getSettings ? t.getSettings().facingMode : ''; return !f || f === facing; };
    const drop = s => s && s.getTracks().forEach(t => { try { t.stop(); } catch (_) {} });
    try { const s = await gum(camConstraints(facing)); if (okFacing(s)) return { s, facing }; drop(s); } catch (_) {}
    if (current) current.getVideoTracks().forEach(t => { try { t.stop(); } catch (_) {} });
    for (const t of camTracks) if (t.kind === 'video' && t.readyState === 'live') { try { t.stop(); } catch (_) {} }
    await new Promise(r => setTimeout(r, 300));
    for (const c of [Object.assign({}, camConstraints(facing), { facingMode: { exact: facing } }), camConstraints(facing), { facingMode: facing }]) {
      try { const s = await gum(c); if (okFacing(s)) return { s, facing }; drop(s); } catch (_) {}
    }
    try { return { s: await gum(camConstraints(oldFacing)), facing: oldFacing }; } catch (_) { return null; }
  }
  async function flipCam() {
    if (!vid || !vid.cam || vid.flipping) return;
    const want = vid.facing === 'user' ? 'environment' : 'user';
    vid.flipping = true; let r;
    try { r = await openOtherCam(want, vid.facing, vid.local); } finally { if (vid) vid.flipping = false; }
    if (!r) { note(T("Couldn't switch cameras on this device.")); if (vid) renderVideo(); return; }
    if (!vid || !vid.cam) { r.s.getTracks().forEach(t => t.stop()); return; }
    if (r.facing !== want) note(T("Couldn't switch cameras on this device."));
    const s = fxCam(r.s), cam = s.getVideoTracks()[0];
    await replaceAll('video', cam);
    vid.local.getVideoTracks().forEach(t => { t.stop(); vid.local.removeTrack(t); });
    vid.local.addTrack(cam); vid.facing = r.facing;
    renderVideo(); if (pv) pvRender();
  }
  function endVideo(tell, msg) {
    const v = vid; if (!v) return;
    try { if (pv) pvClose(false); } catch (_) {}
    vid = null;
    if (tell) sendAll({ t: 'vidend' }, 13);
    for (const p of v.peers.values()) { try { p.call.close(); } catch (_) {} }
    if (v.local) v.local.getTracks().forEach(t => t.stop());
    $('#theirvideo').srcObject = null; $('#myvideo').srcObject = null; $('#fxbar').hidden = true;
    document.querySelectorAll('#tiles video').forEach(x => { x.srcObject = null; x.remove(); });
    setFull(false);
    if (msg) sysLine(msg);
    fxOff();
    renderVideo(); setTalkUI();
    releaseCamera();
  }
  function gotVideoState(L, m) {
    if (m.weak && L.vcam) sysLine(T("{0}'s connection is weak, so their video is paused. You can still hear each other.", nameOf(L)), true);
    else if (m.back && !L.vcam && m.cam) sysLine(T("{0}'s video is back.", nameOf(L)), true);
    L.vcam = !!m.cam; L.vmic = !!m.mic;
    if (vid) renderVideo();
  }
  function gotVideoEnd(L, m) {
    if (!vid) return;
    const p = vpeer(L);
    if (p) { vid.peers.delete(L.id); try { p.call.close(); } catch (_) {} }
    L.vcam = L.vmic = false;
    // Video goes on while anyone else is still in it.
    const left = [...vid.peers.values()].filter(x => x.L.vcam || x.L.vmic || vid.joined);
    if (!vid.peers.size || !left.length) endVideo(false, m && m.declined ? T('{0} declined video.', nameOf(L)) : T('{0} ended the video.', nameOf(L)));
    else { sysLine(m && m.declined ? T('{0} declined video.', nameOf(L)) : T('{0} left the video.', nameOf(L)), true); renderVideo(); }
  }
  // Keep video in step with who's in the call: too many people ends it; newcomers are added; leavers removed.
  function syncVideo() {
    if (!vid) return;
    const ms = members();
    if (!vidOkWith(ms)) { endVideo(true, ms.length >= VID_MAX ? T('Video turned off: video works with up to {0} people.', VID_MAX) : ''); return; }
    for (const [id, p] of vid.peers) if (!ms.includes(p.L)) { vid.peers.delete(id); try { p.call.close(); } catch (_) {} }
    if (vid.joined) meshVideo();
  }
  function setFull(on) {
    $('#stage').classList.toggle('full', !!on); document.body.classList.toggle('vfull', !!on);
    $('#vfull').setAttribute('aria-label', on ? T('Exit full screen') : T('Full screen'));
    if (!on) $('#vidtoast').hidden = true;
    requestAnimationFrame(fitCall);
  }
  let toastTimer = null;
  function vidToast(text) {
    const t = $('#vidtoast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }
  // The <video> showing (and playing the sound of) one person.
  function videoFor(L) {
    if (!isGroup()) return $('#theirvideo');
    const tile = document.querySelector('.tile[data-id="' + CSS.escape(L.id) + '"]');
    if (!tile) return null;
    let v = tile.querySelector('video.rv');
    if (!v) { v = document.createElement('video'); v.className = 'rv'; v.playsInline = true; v.autoplay = true; v.hidden = true; tile.insertBefore(v, tile.firstChild); }
    return v;
  }
  function renderVideo() {
    try { if (cls) classBitrates(); } catch (_) {}
    try { if (docs.size) docFace(); } catch (_) {}
    try { if (pv) pvRender(); } catch (_) {}
    const on = !!vid, st = $('#stage'), group = isGroup();
    // In a group the buttons sit under the tiles; one-to-one they sit on the picture.
    const home = group ? $('#gvid') : st;
    // The start-video button lives in the column of round buttons on the right.
    for (const id of ['#vidask', '#vidbar']) { const el = $(id); if (el.parentNode !== home) home.append(el); }
    $('#gvid').hidden = !group || !on;
    document.body.classList.toggle('gvidbar', !$('#gvid').hidden);
    st.classList.toggle('invideo', on && !group);
    $('#vidstart').hidden = on || !videoReady(); $('#voicestart').hidden = $('#vidstart').hidden;
    $('#vidask').hidden = !(on && !vid.joined);
    if (on && !vid.joined) {   // v123: a voice call asks "Join" first; a video call asks to turn on the camera first
      const who = vid.starter ? nameOf(vid.starter) : T('Someone'), vc = vid.voice;
      $('#vidasktext').textContent = vc ? T('{0} started a voice call.', who) : T('{0} started video. Turn on yours?', who);
      $('#vaskaudio').textContent = vc ? T('Join') : T('Just audio'); $('#vaskaudio').classList.toggle('ghost', !vc);
      $('#vaskcam').textContent = vc ? T('Join with video') : T('Turn on camera'); $('#vaskcam').classList.toggle('ghost', vc);
      $('#vaskaudio').parentNode.insertBefore(vc ? $('#vaskaudio') : $('#vaskcam'), vc ? $('#vaskcam') : $('#vaskaudio'));
    }
    $('#vidbar').hidden = !(on && vid.joined);
    $('#vfull').hidden = group;
    if (!group) {
      const p = on && members()[0] ? vpeer(members()[0]) : null, L = p && p.L;
      const tv = $('#theirvideo'), showRemote = !!(p && p.remote && L.vcam);
      tv.hidden = !showRemote;
      if (p && p.remote && tv.srcObject !== p.remote) tv.srcObject = p.remote;
      if (!p && tv.srcObject) tv.srcObject = null;
      const mv = $('#myvideo'), mine = on && vid.cam;
      mv.hidden = !mine;
      if (mine && mv.srcObject !== vid.local) { mv.srcObject = vid.local; mv.play().catch(() => {}); }
      mv.classList.toggle('mirror', !!(on && vid.facing === 'user'));
    } else {
      for (const L of members()) {
        const p = on ? vpeer(L) : null, tile = document.querySelector('.tile[data-id="' + CSS.escape(L.id) + '"]');
        if (!tile) continue;
        if (!p || !p.remote) { const old = tile.querySelector('video.rv'); if (old) { old.srcObject = null; old.remove(); } tile.classList.remove('vidon'); continue; }
        const v = videoFor(L);
        if (v.srcObject !== p.remote) { v.srcObject = p.remote; v.play().catch(() => { $('#soundon').hidden = false; }); }
        v.hidden = !L.vcam; tile.classList.toggle('vidon', !!L.vcam);
      }
      const meTile = document.querySelector('.tile.me');
      if (meTile) {
        let mv = meTile.querySelector('video.mv');
        if (on && vid.cam) {
          if (!mv) { mv = document.createElement('video'); mv.className = 'mv'; mv.playsInline = true; mv.autoplay = true; mv.muted = true; meTile.insertBefore(mv, meTile.firstChild); }
          if (mv.srcObject !== vid.local) { mv.srcObject = vid.local; mv.play().catch(() => {}); }
          mv.classList.toggle('mirror', vid.facing === 'user'); meTile.classList.add('vidon');
        } else { if (mv) { mv.srcObject = null; mv.remove(); } meTile.classList.remove('vidon'); }
      }
    }
    if (on) {
      $('#vmic').setAttribute('aria-pressed', vid.mic ? 'true' : 'false');
      $('#vcam').setAttribute('aria-pressed', vid.cam ? 'true' : 'false');
      $('#vflip').hidden = !vid.cam;
      $('#vfx').hidden = !vid.cam || !FX;
    }
  }
  $('#vidstart').addEventListener('click', () => startVideo(true));
  $('#voicestart').addEventListener('click', () => startVideo(false));
  $('#vaskcam').addEventListener('click', () => joinVideo(true));
  $('#vaskaudio').addEventListener('click', () => joinVideo(false));
  $('#vaskno').addEventListener('click', () => { if (vid) { sendAll({ t: 'vidend', declined: 1 }, 13); endVideo(false, T('You declined video.')); } });
  $('#vmic').addEventListener('click', toggleMic);
  $('#vcam').addEventListener('click', toggleCam);
  $('#vflip').addEventListener('click', flipCam);
  $('#vend').addEventListener('click', () => endVideo(true, T('You ended the video.')));
  $('#vfull').addEventListener('click', () => setFull(!$('#stage').classList.contains('full')));
  $('#vidtoast').addEventListener('click', () => setFull(false));
  // While your camera is on, tapping your small window switches cameras instead of changing your photo.
  $('#pip').addEventListener('click', e => { if (vid && vid.cam) { e.preventDefault(); flipCam(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#stage').classList.contains('full')) setFull(false); });
  window.__cherVideo = () => {
    if (!vid) return null;
    const ps = [...vid.peers.values()], p = ps[0] || {}, L = p.L || {};
    return { cam: vid.cam, mic: vid.mic, joined: vid.joined, remoteCam: !!L.vcam, hasRemote: !!p.remote, peers: ps.length,
      remoteVideoLive: !!(p.remote && p.remote.getVideoTracks()[0] && p.remote.getVideoTracks()[0].readyState === 'live'),
      live: ps.filter(x => x.remote && x.remote.getVideoTracks()[0] && x.remote.getVideoTracks()[0].readyState === 'live').length };
  };

  // ======================= v90: class mode =======================
  // For a tutor or teacher with a small class, still straight between the devices. The teacher's camera goes to
  // everyone in good quality; students send light, smaller video so every computer can keep up with up to 10 people.
  // The teacher can show one student big for everyone, mute everyone, and see raised hands.
  const CLASS_PROTO = 23, CLASS_MAX = 10, BASE_MAX = MAX_PEOPLE, BASE_VID = VID_MAX;
  let cls = null;   // { host: peerId of the teacher, spot: peerId or '' }
  const isTeacher = () => !!(cls && cls.host === meId());
  const classPerson = id => id === meId() ? null : links.get(id);
  function classSet(on, host, spot) {
    const was = !!cls;
    cls = on ? { host, spot: spot || '' } : null;
    MAX_PEOPLE = on ? CLASS_MAX : BASE_MAX; VID_MAX = on ? CLASS_MAX : BASE_VID;
    if (!on) for (const L of links.values()) L.hand = false;
    myHand = false; classRender(); renderStage(); classBitrates();
    if (on && !was) sysLine(isTeacher() ? T('Class mode is on. Up to {0} people can join, and students send lighter video so everyone fits.', CLASS_MAX) : T('Class mode is on. {0} is teaching.', nameOf(classPerson(host) || {})), true);
    if (on && !was && isTeacher()) sysLine(T('Tap the corners icon on a student to show them big'), true);
    if (!on && was) sysLine(T('Class mode is off.'), true);
  }
  $('#mclass').addEventListener('click', () => {
    closeMore();
    if (cls) { classEndAsk(); return; }
    if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return; }
    // v116: teaching needs room for the chalkboard and the class beside it, so a phone can't start class mode (students on phones still join)
    if (Math.round(window.visualViewport ? visualViewport.width : innerWidth) < 1000) { note(T('Class mode is for teaching from a computer, or a tablet held sideways. Students can join from any phone.'), 'warn'); return; }
    if (members().some(L => !(L.proto >= CLASS_PROTO))) { noteUpdate(T('Everyone in the call needs the latest Telegrf for class mode.')); return; }
    sendAll({ t: 'class', on: 1, host: meId() }, CLASS_PROTO); classSet(true, meId());
  });
  function gotClass(L, m) {
    if (m.on) { if (String(m.host) !== L.id && !(cls && cls.host === String(m.host))) return; classSet(true, L.id, typeof m.spot === 'string' ? m.spot.slice(0, 80) : ''); }
    else if (cls && cls.host === L.id) classSet(false);
  }
  // someone joins a class: the teacher tells them it's a class (and who's shown big)
  function classJoin(L) { if (isTeacher() && L.proto >= CLASS_PROTO) sendTo(L, { t: 'class', on: 1, host: meId(), spot: cls.spot }); }
  function classLeft(L) { if (cls && cls.host === L.id) classSet(false); else if (cls && cls.spot === L.id) { cls.spot = ''; classRender(); renderStage(); classBitrates(); } }
  // showing one person big
  function classSpot(id) {
    if (!isTeacher()) return; cls.spot = cls.spot === id ? '' : id;
    sendAll({ t: 'spot', id: cls.spot }, CLASS_PROTO); classRender(); renderStage(); classBitrates();
  }
  function gotSpot(L, m) { if (!cls || cls.host !== L.id) return; cls.spot = typeof m.id === 'string' ? m.id.slice(0, 80) : ''; classRender(); renderStage(); classBitrates(); if (cls.spot === meId()) note(T('The teacher is showing you big for everyone.')); }
  // mute everyone, raise hands
  $('#clmute').addEventListener('click', () => { if (!isTeacher()) return; sendAll({ t: 'muteall' }, CLASS_PROTO); note(T('Everyone else is muted. They can unmute themselves to talk.')); });
  function gotMuteAll(L) { if (!cls || cls.host !== L.id) return; if (vid && vid.mic) toggleMic(); note(T('The teacher muted everyone. Tap the microphone to talk.')); }
  let myHand = false;
  $('#clhand').addEventListener('click', () => { myHand = !myHand; sendAll({ t: 'hand', up: myHand ? 1 : 0 }, CLASS_PROTO); classRender(); renderStage(); });
  function gotHand(L, m) {
    if (!cls) return; L.hand = !!m.up; renderStage(); classCount();
    if (L.hand && isTeacher()) { sysLine(T('{0} raised their hand.', nameOf(L)), true); try { messageAlert(); } catch (_) {} }
  }
  $('#clboard').addEventListener('click', () => { if (isTeacher()) docBoard(); });
  $('#clend').addEventListener('click', classEndAsk);
  // v102: ending class mode also closes the chalkboards (asking first if there's work on them)
  function classEndAsk() {
    if (!isTeacher()) return;
    docCloseAll(true, () => { if (isTeacher()) { sendAll({ t: 'class', on: 0 }, CLASS_PROTO); classSet(false); } });
  }
  // v115: the class bar shows for a few seconds, then tucks into a small cap button beside the call buttons
  // (so it never sits over anyone's face); tapping the cap brings the bar back, and it tucks away again after a moment.
  let clOpen = false, clWasOn = false, clTimer = 0, clHover = false;
  const clTuck = (ms = 5000) => { clearTimeout(clTimer); clTimer = setTimeout(() => { if (clHover) return clTuck(2500); clOpen = false; classRender(); }, ms); };
  const clShow = () => { clOpen = true; classRender(); clTuck(); };
  // the cap sits just above the call buttons on the left, so it never covers a button, the message box or a face
  function clPlace() {
    const pill = $('#clpill'); if (pill.hidden) return;
    const rows = [...document.querySelectorAll('#session .livecol button, #session .vidbar button')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect());
    if (!rows.length) { pill.style.top = pill.style.left = ''; return; }
    const top = Math.min(...rows.map(r => r.top)), left = Math.min(...rows.map(r => r.left)), sess = $('#session').getBoundingClientRect();
    pill.style.top = Math.max(sess.top + 60, Math.round(top - 48)) + 'px'; pill.style.left = Math.max(sess.left + 8, Math.round(left)) + 'px';
  }
  setInterval(() => { if (cls && !$('#clpill').hidden) clPlace(); }, 700);
  $('#clpill').addEventListener('click', clShow);
  { const bar = $('#classbar');
    // a mouse resting on the bar keeps it open; a tap doesn't (a tapped button keeps focus, which kept the bar open for good)
    bar.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') clHover = true; }); bar.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { clHover = false; clTuck(2500); } });
    bar.addEventListener('click', () => { if (cls) clTuck(); }); }
  function classRender() {
    const on = !!cls, bar = $('#classbar');
    if (on && !clWasOn) { clOpen = true; clTuck(6000); } clWasOn = on;
    bar.hidden = !on || !clOpen; $('#clpill').hidden = !on || clOpen; classCount(); requestAnimationFrame(clPlace);
    document.body.classList.toggle('classon', on); $('#mclass').classList.toggle('on', on);
    $('#mclass span').textContent = on && isTeacher() ? T('End class mode') : T('Class mode');
    if (!on) return;
    $('#clwho').textContent = isTeacher() ? T('You are teaching') : T('{0} is teaching', nameOf(classPerson(cls.host) || {}));
    $('#clmute').hidden = $('#clend').hidden = $('#clboard').hidden = !isTeacher(); $('#clhint').hidden = !isTeacher();
    $('#clhand').hidden = isTeacher(); $('#clhand').classList.toggle('on', myHand); $('#clhand span').textContent = myHand ? T('Lower hand') : T('Raise hand');
  }
  // the tiles: who's big, hands, the teacher's "show big" buttons
  // raised hands, shown on the cap button while the bar is tucked away
  function classCount() {
    const n = cls && isTeacher() ? [...links.values()].filter(L => L.hand).length : 0, c = $('#clcount'), pill = $('#clpill');
    c.hidden = !n; c.textContent = n ? String(n) : ''; pill.classList.toggle('hands', !!n);
  }
  function classTiles(grid) {
    grid.classList.toggle('class', !!cls);
    for (const el of grid.children) {
      const id = el.dataset.id === 'me' ? meId() : el.dataset.id, L = el.dataset.id === 'me' ? null : links.get(el.dataset.id);
      const big = !!cls && (cls.spot ? id === cls.spot : (id === cls.host && !isTeacher()));
      el.classList.toggle('big', big); el.classList.toggle('teacher', !!cls && id === cls.host);
      const hand = !!cls && (L ? !!L.hand : myHand);
      let hb = el.querySelector('.handbadge'); if (hand && !hb) { hb = el2('span', 'handbadge', '✋'); hb.setAttribute('aria-label', T('Hand raised')); el.append(hb); } else if (!hand && hb) hb.remove();
      let sb = el.querySelector('.spotbtn');
      if (isTeacher() && el.dataset.id !== 'me') {
        if (!sb) { sb = el2('button', 'spotbtn', ''); sb.type = 'button'; sb.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'; sb.addEventListener('click', ev => { ev.stopPropagation(); classSpot(el.dataset.id); }); el.append(sb); }
        sb.setAttribute('aria-label', cls.spot === el.dataset.id ? T('Stop showing big') : T('Show big for everyone')); sb.title = sb.getAttribute('aria-label'); sb.classList.toggle('on', cls.spot === el.dataset.id);
      } else if (sb) sb.remove();
    }
  }
  const el2 = (tag, cls2, text) => { const e = document.createElement(tag); e.className = cls2; if (text != null) e.textContent = text; return e; };
  // how much video each computer sends: the teacher (or the student shown big) gets most of the room
  let clBrTimer = 0;
  function classBitrates() {
    clearTimeout(clBrTimer);
    clBrTimer = setTimeout(() => {
      if (!vid) return; const peers = [...vid.peers.values()], n = Math.max(1, peers.length);
      const main = cls && (cls.spot ? cls.spot === meId() : isTeacher());
      for (const p of peers) {
        const s = p.call && callSender(p.call, 'video'); if (!s || !s.getParameters) continue;
        const prm = s.getParameters(); if (!prm.encodings || !prm.encodings.length) prm.encodings = [{}];
        const e = prm.encodings[0];
        if (!cls) { delete e.maxBitrate; delete e.maxFramerate; e.scaleResolutionDownBy = 1; }
        else if (main) { e.maxBitrate = Math.round(Math.max(250000, Math.min(1200000, 4000000 / n))); e.scaleResolutionDownBy = 1; delete e.maxFramerate; }
        else { e.maxBitrate = 150000; e.scaleResolutionDownBy = 3; e.maxFramerate = 12; }
        s.setParameters(prm).catch(() => {});
      }
    }, 300);
  }

  // ======================= v92: help me mode =======================
  // For someone who can't find their way around Telegrf (a parent, a client). Only the person being helped can turn it
  // on. The helper picks a task; the right button glows on the other screen with "Tap here", step by step. If the
  // person allows it, the helper can also press some buttons inside Telegrf for them. Never: sign, save, send files,
  // allow a recording, turn on a camera or microphone, or anything outside Telegrf.
  const HELP_PROTO = 24;
  // steps: buttons in order (first visible match of each). do: how many of the first steps the helper may press for them.
  const HELP_TASKS = [
    { k: 'doc', t: 'Show a document', steps: ['#livfiles', '#mdoc', '#docfile'], do: 2 },
    { k: 'scan', t: 'Scan with a phone', steps: ['#livfiles', '#mdoc', '#docscan'], do: 3 },
    { k: 'blank', t: 'Blank page', steps: ['#livfiles', '#mdoc', '#docblank'], do: 3 },
    { k: 'back', t: 'Back to the documents', steps: ['#docpillgo'], do: 1 },
    { k: 'next', t: 'Next page', steps: ['#docbox:not([hidden]) .docnav button:nth-child(3)'], do: 1 },
    { k: 'zoom', t: 'Zoom in', steps: ['#docbox:not([hidden]) .doczoom button:last-child'], do: 1 },
    { k: 'type', t: 'Type on the page', steps: ['#doctext'], do: 1 },
    { k: 'sign', t: 'Sign', steps: ['#docsign'], do: 0 },
    { k: 'save', t: 'Save', steps: ['#docbox:not([hidden]) .docvbtn.save'], do: 0 },
    { k: 'video', t: 'Turn on video', steps: ['#vidstart, #vaskcam'], do: 0 },
    { k: 'mic', t: 'Microphone', steps: ['#vmic'], do: 0 },
    { k: 'caps', t: 'Captions', steps: ['#livfiles', '#mcaps'], do: 1 },
    { k: 'file', t: 'Send a file', steps: ['#composer .attach'], do: 0 },
    { k: 'flip', t: 'Switch camera', steps: ['#vflip'], do: 0 },
    { k: 'point', t: 'Point on video', steps: ['#livfiles', '#mpoint'], do: 0 },
  ];
  let help = null;   // { role: 'helper' | 'helpee', L, press }
  const helpTask = k => HELP_TASKS.find(x => x.k === k);
  const shown = e => !!(e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const findStep = sel => { try { return [...document.querySelectorAll(sel)].find(shown) || null; } catch (_) { return null; } };
  $('#mhelp').addEventListener('click', () => { closeMore(); helpChoose(); });
  function helpChoose() {
    if (!inSession || !members().length) { note(T('Connect to another device first.'), 'warn'); return; }
    if (help) { helpEnd(true); return; }
    const list = $('#helplist'); list.innerHTML = '';
    for (const L of members()) {
      const row = el('div', 'helprow'), nm = el('b', '', nameOf(L)), b1 = el('button', '', T('Ask for help')), b2 = el('button', 'quiet', T('Offer to help'));
      b1.type = b2.type = 'button';
      const old = !(L.proto >= HELP_PROTO);
      b1.disabled = b2.disabled = old; if (old) nm.append(el('small', '', ' · ' + T('needs the latest Telegrf')));
      b1.addEventListener('click', () => { $('#helpsheet').hidden = true; helpStart(L); });
      b2.addEventListener('click', () => { $('#helpsheet').hidden = true; sendTo(L, { t: 'helpoffer' }); note(T('Offered to help {0}. They need to say yes on their screen.', nameOf(L))); });
      row.append(nm, b1, b2); list.append(row);
    }
    $('#helpsheet').hidden = false;
  }
  // the person being helped starts it (asking, or saying yes to an offer)
  function helpStart(L) {
    if (help) helpEnd(true);
    help = { role: 'helpee', L, press: false };
    sendTo(L, { t: 'helpon', press: 0 }); helpRender();
    sysLine(T('{0} can now show you where to tap.', nameOf(L)), true);
  }
  let helpOffer = null;
  function gotHelpOffer(L) {
    if (help) return; helpOffer = L;
    $('#helpq').textContent = T("{0} offers to help you find things in Telegrf. They can show you where to tap. They can't see or use anything outside Telegrf.", nameOf(L));
    $('#helpoffer').hidden = false; messageAlert();
  }
  $('#hoyes').addEventListener('click', () => { $('#helpoffer').hidden = true; const L = helpOffer; helpOffer = null; if (L && members().includes(L)) helpStart(L); });
  $('#hono').addEventListener('click', () => { $('#helpoffer').hidden = true; if (helpOffer) sendTo(helpOffer, { t: 'helpno' }); helpOffer = null; });
  function gotHelpNo(L) { note(T('{0} said no thanks to help.', nameOf(L))); }
  function gotHelpOn(L, m) {   // I'm the helper now (or the press setting changed)
    if (help && help.role === 'helpee') return;
    const first = !help; help = { role: 'helper', L, press: !!m.press }; helpRender();
    if (first) { sysLine(T('You are helping {0}. Pick something below and it will glow on their screen.', nameOf(L)), true); messageAlert(); }
  }
  function helpEnd(tell) {
    const h = help; if (!h) return; help = null; guideStop();
    if (tell) sendTo(h.L, { t: 'helpoff' });
    helpRender(); sysLine(T('Help mode ended.'), true);
  }
  function gotHelpOff(L) { if (help && help.L === L) helpEnd(false); }
  function helpLeft(L) { if (help && help.L === L) helpEnd(false); if (helpOffer === L) { helpOffer = null; $('#helpoffer').hidden = true; } }
  $('#hbstop').addEventListener('click', () => helpEnd(true));
  $('#hpstop').addEventListener('click', () => helpEnd(true));
  $('#hbpress').addEventListener('click', () => {
    if (!help || help.role !== 'helpee') return; help.press = !help.press;
    sendTo(help.L, { t: 'helpon', press: help.press ? 1 : 0 }); helpRender();
    sysLine(help.press ? T('{0} can now press some buttons in Telegrf for you.', nameOf(help.L)) : T('{0} can no longer press buttons for you.', nameOf(help.L)), true);
  });
  function helpRender() {
    const h = help;
    $('#helpbar').hidden = !(h && h.role === 'helpee'); $('#helppanel').hidden = !(h && h.role === 'helper');
    $('#mhelp').classList.toggle('on', !!h); document.body.classList.toggle('helping', !!h);
    if (!h) return;
    if (h.role === 'helpee') {
      $('#hbtext').textContent = T('{0} is helping you', nameOf(h.L));
      $('#hbpress').textContent = h.press ? T('Stop them pressing buttons') : T('Let them press buttons'); $('#hbpress').classList.toggle('on', h.press);
      return;
    }
    $('#hptitle').textContent = T('Helping {0}', nameOf(h.L));
    $('#hppress').textContent = h.press ? T('They let you press some buttons for them.') : T('Only showing. They can let you press buttons from their screen.');
    const list = $('#hptasks'); list.innerHTML = '';
    for (const t of HELP_TASKS) {
      const row = el('div', 'hprow'), name = el('span', '', T(t.t)), show = el('button', '', T('Show them')); show.type = 'button';
      show.addEventListener('click', () => { sendTo(h.L, { t: 'helpshow', k: t.k }); $('#hpstat').textContent = T('Showing "{0}" on their screen…', T(t.t)); });
      row.append(name, show);
      if (h.press && t.do) { const go = el('button', 'quiet', t.do >= t.steps.length ? T('Do it for them') : T('Get them there')); go.type = 'button'; go.addEventListener('click', () => { sendTo(h.L, { t: 'helpdo', k: t.k }); $('#hpstat').textContent = T('Doing "{0}" for them…', T(t.t)); }); row.append(go); }
      list.append(row);
    }
  }
  $('#hpfold').addEventListener('click', () => $('#helppanel').classList.toggle('folded'));
  // on the helped person's screen: glow on the button, step by step
  let guide = null;   // { task, i, el, raf }
  function gotHelpShow(L, m) { if (!help || help.role !== 'helpee' || help.L !== L) return; const t = helpTask(String(m.k)); if (t) guideStart(t, 0); }
  async function gotHelpDo(L, m) {
    if (!help || help.role !== 'helpee' || help.L !== L || !help.press) return;
    const t = helpTask(String(m.k)); if (!t || !t.do) return;
    guideStop();
    for (let i = 0; i < t.do; i++) {
      const e = findStep(t.steps[i]); if (!e) { if (i === 0) { sendTo(L, { t: 'helpprog', k: t.k, miss: 1 }); return; } continue; }
      e.click(); await new Promise(r => setTimeout(r, 350));
    }
    note(T('{0} pressed "{1}" for you.', nameOf(L), T(t.t)));
    if (t.do < t.steps.length) guideStart(t, t.do); else sendTo(L, { t: 'helpprog', k: t.k, done: 1 });
  }
  function guideStart(t, i) {
    guideStop();
    // skip steps already done (e.g. the menu is already open)
    let j = i; while (j < t.steps.length - 1 && !findStep(t.steps[j]) && findStep(t.steps[j + 1])) j++;
    const e = findStep(t.steps[j]);
    if (!e) { if (help) sendTo(help.L, { t: 'helpprog', k: t.k, miss: 1 }); note(T("{0} wanted to show you something that isn't on your screen right now.", help ? nameOf(help.L) : '')); return; }
    guide = { t, i: j, el: e };
    $('#hgtext').textContent = (j === t.steps.length - 1 ? T('Tap here') : T('Tap here first')) + ' · ' + T(t.t);
    $('#hgwho').textContent = help ? T('{0} is showing you', nameOf(help.L)) : '';
    $('#hgring').hidden = $('#hgtip').hidden = false;
    try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
    const loop = () => { if (!guide) return; guidePlace(); guide.raf = requestAnimationFrame(loop); }; loop();
    if (help) sendTo(help.L, { t: 'helpprog', k: t.k, step: j + 1, of: t.steps.length });
  }
  function guidePlace() {
    let e = guide.el; if (!shown(e)) { e = findStep(guide.t.steps[guide.i]); if (e) guide.el = e; }
    const ring = $('#hgring'), tip = $('#hgtip'); if (!e) { ring.hidden = tip.hidden = true; return; }
    ring.hidden = tip.hidden = false;
    const r = e.getBoundingClientRect(), pad = 6;
    Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    const tw = tip.offsetWidth, th = tip.offsetHeight, below = r.bottom + 14 + th < innerHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, r.left + r.width / 2 - tw / 2)) + 'px';
    tip.style.top = (below ? r.bottom + 14 : Math.max(8, r.top - th - 14)) + 'px';
    tip.classList.toggle('above', !below);
  }
  function guideStop() { if (guide && guide.raf) cancelAnimationFrame(guide.raf); guide = null; $('#hgring').hidden = $('#hgtip').hidden = true; }
  $('#hgclose').addEventListener('click', guideStop);
  // when they tap the glowing button, move on to the next one
  document.addEventListener('click', e => {
    if (!guide || !guide.el || !guide.el.contains(e.target)) return;
    const g = guide; guideStop();
    if (g.i < g.t.steps.length - 1) setTimeout(() => { if (help) guideStart(g.t, g.i + 1); }, 400);
    else if (help) { sendTo(help.L, { t: 'helpprog', k: g.t.k, done: 1 }); }
  }, true);
  function gotHelpProg(L, m) {
    if (!help || help.role !== 'helper' || help.L !== L) return; const t = helpTask(String(m.k)); if (!t) return;
    $('#hpstat').textContent = m.miss ? T("\"{0}\" isn't on their screen right now.", T(t.t)) : m.done ? T('Done: {0}', T(t.t)) : T('Showing "{0}": step {1} of {2}', T(t.t), +m.step || 1, +m.of || 1);
  }

  // ======================= v93: point on video =======================
  // For a repair tech, a tutor or family helping from far away. One person's camera is shown big on both screens;
  // either of you can point at a spot, draw, add a label, or freeze the picture so the marks stay put while you talk.
  // Spots are kept as fractions of the camera picture, so they land in the same place on both screens even when the
  // screens are different sizes. Straight between the devices, like everything else.
  const PV_PROTO = 25, PV_INK = ['#ff3b5c', '#ffd60a', '#2ee6a6', '#3da5ff', '#ffffff'], PV_TOUCH = NATIVE || STT_PHONE || ('ontouchstart' in window);
  let pv = null;   // { L, mine, tool, color, marks: Map, pings: Map, frz, draft, raf, tipOff, ask }
  const pvNum = v => Math.max(0, Math.min(10000, Math.round(+v || 0)));
  function pvChoose() {
    closeMore();
    if (pv) { pvClose(true); return; }
    if (!vid || !vid.joined) { note(T('Start video first. Then you can point at what a camera shows.'), 'warn'); return; }
    const ms = members(), opts = [];
    for (const L of ms) if (L.proto >= PV_PROTO && vpeer(L)) { if (L.vcam) opts.push([L, false]); if (vid.cam) opts.push([L, true]); }
    if (!opts.length) {
      if (ms.some(L => !(L.proto >= PV_PROTO))) noteUpdate(T('Everyone in the call needs the latest Telegrf to point on video.'));
      else note(T('Turn on a camera first. Then you can point at what it shows.'), 'warn');
      return;
    }
    if (opts.length === 1) { pvOpen(opts[0][0], opts[0][1], true); return; }
    const list = $('#pvlist'); list.innerHTML = '';
    for (const [L, mine] of opts) {
      const b = el('button', 'disapopt', mine ? (ms.length > 1 ? T('Show {0} your camera', nameOf(L)) : T('Your camera')) : T("{0}'s camera", nameOf(L)));
      b.type = 'button'; b.addEventListener('click', () => { $('#pvsheet').hidden = true; pvOpen(L, mine, true); }); list.append(b);
    }
    $('#pvsheet').hidden = false;
  }
  function pvOpen(L, mine, tell) {
    if (pv) pvClose(pv.L !== L);
    pv = { L, mine, tool: 'point', color: mine ? 1 : 0, marks: new Map(), pings: new Map(), frz: null, draft: null, raf: 0, tipOff: false, ask: false };
    if (tell) sendTo(L, { t: 'pvopen', cam: mine ? 'me' : 'you' });
    document.querySelectorAll('.pvdot').forEach((x, j) => x.classList.toggle('on', j === pv.color));
    $('#pvbox').hidden = false; document.body.classList.add('pointing'); $('#vpoint').classList.add('on'); $('#mpoint').classList.add('on');
    pvSetTool('point'); pvRender();
    const loop = () => { if (!pv) return; pvDraw(); pv.raf = requestAnimationFrame(loop); }; loop();
  }
  function gotPvOpen(L, m) {
    if (!vid) return;
    pvOpen(L, m.cam === 'you', false);
    sysLine(pv.mine ? T('{0} is pointing at what your camera shows.', nameOf(L)) : T('{0} is showing you their camera. Tap to point at something.', nameOf(L)), true);
    try { messageAlert(); } catch (_) {}
  }
  function pvClose(tell) {
    const p = pv; if (!p) return; pv = null;
    if (p.raf) cancelAnimationFrame(p.raf);
    if (tell) sendTo(p.L, { t: 'pvclose' });
    $('#pvbox').hidden = true; document.body.classList.remove('pointing'); $('#vpoint').classList.remove('on'); $('#mpoint').classList.remove('on');
    const v = $('#pvvid'); v.srcObject = null; $('#pvimg').removeAttribute('src'); $('#pvtext').hidden = true;
  }
  function gotPvClose(L) { if (pv && pv.L === L) { pvClose(false); sysLine(T('{0} stopped pointing on video.', nameOf(L)), true); } }
  function pvLeft(L) { if (pv && pv.L === L) pvClose(false); }

  // what's on screen: the live camera, or the frozen picture
  function pvSrc() {
    if (!pv) return;
    const v = $('#pvvid'), p = vpeer(pv.L);
    const s = pv.mine ? vid && vid.local : p && p.remote, t = s && s.getVideoTracks()[0];
    if (!t) { if (v.srcObject) v.srcObject = null; return; }
    if (v._tid !== t.id) { v._tid = t.id; v.srcObject = new MediaStream([t]); v.play().catch(() => {}); }
  }
  function pvRender() {
    if (!pv) return;
    pvSrc();
    const L = pv.L, f = pv.frz;
    $('#pvtitle').textContent = pv.mine ? T('Your camera') : T("{0}'s camera", nameOf(L));
    $('#pvsub').textContent = f ? T('Frozen picture. Marks stay put.') : pv.mine ? T('{0} can point and draw on what you show.', nameOf(L)) : T('Tap to point. You can also draw, add a label or freeze the picture.');
    $('#pvvid').hidden = !!f; $('#pvimg').hidden = !(f && f.img); $('#pvwait').hidden = !(f && !f.img);
    const fb = $('#pvfreeze'); fb.classList.toggle('on', !!f); fb.querySelector('span').textContent = f ? T('Go live') : T('Freeze');
    fb.setAttribute('aria-label', f ? T('Go live') : T('Freeze'));
    $('#pvflip').hidden = !(pv.mine && vid && vid.cam && PV_TOUCH);
    // a tip line: what would make this work better right now
    let tip = '', btn = '', act = null;
    if (pv.mine) {
      if (!(vid && vid.cam)) { tip = T('Your camera is off.'); btn = T('Turn on camera'); act = () => toggleCam(); }
      else if (PV_TOUCH && vid.facing === 'user') { tip = pv.ask ? T('{0} asks you to show the back camera.', nameOf(L)) : T('Use your back camera to show the problem, and hold the phone steady.'); btn = T('Switch camera'); act = () => flipCam(); }
      else if (pv.ask) { tip = T('Hold the phone steady, or lean it against something.'); }
    } else {
      if (!L.vcam) { tip = T("{0}'s camera is off.", nameOf(L)); btn = T('Ask them to turn it on'); act = () => { sendTo(L, { t: 'pvask', k: 'cam' }); note(T('Asked {0} to turn on their camera.', nameOf(L))); }; }
      else if (!pv.tipOff) { tip = T('Tip: ask them to use the back camera and hold the phone steady. Freeze the picture to draw on it.'); btn = T('Ask for back camera'); act = () => { sendTo(L, { t: 'pvask', k: 'back' }); note(T('Asked {0} to show the back camera.', nameOf(L))); }; }
    }
    $('#pvtip').hidden = !tip || (pv.tipOff && !pv.ask && (pv.mine ? !!(vid && vid.cam) : !!L.vcam));
    $('#pvtiptext').textContent = tip; const tb = $('#pvtipbtn'); tb.hidden = !btn; tb.textContent = btn; tb.onclick = act;
    $('#pvtip').classList.toggle('ask', !!pv.ask);
  }
  function gotPvAsk(L, m) {
    if (!pv || pv.L !== L || !pv.mine) return;
    pv.ask = true; pv.tipOff = false; pvRender(); try { messageAlert(); } catch (_) {}
    sysLine(m.k === 'cam' ? T('{0} asks you to turn on your camera.', nameOf(L)) : T('{0} asks you to show the back camera.', nameOf(L)), true);
    setTimeout(() => { if (pv && pv.ask) { pv.ask = false; pvRender(); } }, 12000);
  }
  $('#pvtipx').addEventListener('click', () => { if (pv) { pv.tipOff = true; pv.ask = false; $('#pvtip').hidden = true; } });
  $('#pvclose').addEventListener('click', () => pvClose(true));
  $('#pvflip').addEventListener('click', () => flipCam());
  $('#vpoint').addEventListener('click', pvChoose);
  $('#mpoint').addEventListener('click', pvChoose);

  // where the picture sits inside the stage (it's fitted whole, so there can be bars at the sides)
  function pvFit() {
    const st = $('#pvstage'), W = st.clientWidth, H = st.clientHeight, f = pv && pv.frz, v = $('#pvvid');
    const w = f ? f.w : v.videoWidth, h = f ? f.h : v.videoHeight;
    if (!w || !h || !W || !H) return null;
    const s = Math.min(W / w, H / h), dw = w * s, dh = h * s;
    return { x: (W - dw) / 2, y: (H - dh) / 2, w: dw, h: dh, W, H };
  }
  const pvAt = e => { const r = pvFit(), b = $('#pvcv').getBoundingClientRect(); if (!r) return null; const x = (e.clientX - b.left - r.x) / r.w, y = (e.clientY - b.top - r.y) / r.h; return x < -0.02 || y < -0.02 || x > 1.02 || y > 1.02 ? null : [pvNum(x * 10000), pvNum(y * 10000)]; };

  // ---------- drawing the marks (also used for the saved picture) ----------
  function pvMarks(g, r, lw, now) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    const X = v => r.x + v / 10000 * r.w, Y = v => r.y + v / 10000 * r.h;
    const all = [...pv.marks.values()]; if (pv.draft) all.push(pv.draft);
    for (const m of all) {
      const c = PV_INK[m.c] || PV_INK[0], p = m.p; if (!p || p.length < 2) continue;
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = lw; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = lw * 0.9;
      if (m.k === 'pen') { g.beginPath(); for (let i = 0; i < p.length; i += 2) i ? g.lineTo(X(p[i]), Y(p[i + 1])) : g.moveTo(X(p[i]), Y(p[i + 1])); if (p.length === 2) g.lineTo(X(p[0]) + 0.1, Y(p[1])); g.stroke(); }
      else if (m.k === 'arrow' && p.length >= 4) {
        const x1 = X(p[0]), y1 = Y(p[1]), x2 = X(p[2]), y2 = Y(p[3]), a = Math.atan2(y2 - y1, x2 - x1), hl = lw * 4.2;
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
        g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - hl * Math.cos(a - 0.45), y2 - hl * Math.sin(a - 0.45)); g.lineTo(x2 - hl * Math.cos(a + 0.45), y2 - hl * Math.sin(a + 0.45)); g.closePath(); g.fill();
      } else if (m.k === 'text' && m.s) {
        const fs = Math.max(13, lw * 3.6), x = X(p[0]), y = Y(p[1]);
        g.font = `700 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`; g.textBaseline = 'middle';
        const tw = g.measureText(m.s).width, pad = fs * 0.45, bx = Math.min(Math.max(r.x, x - tw / 2 - pad), r.x + r.w - tw - pad * 2);
        g.shadowBlur = 0; g.fillStyle = 'rgba(10,12,18,.82)'; g.beginPath(); g.roundRect(bx, y - fs * 0.8, tw + pad * 2, fs * 1.6, fs * 0.5); g.fill();
        g.lineWidth = Math.max(2, lw * 0.4); g.stroke(); g.fillStyle = '#fff'; g.fillText(m.s, bx + pad, y + 1);
      }
    }
    g.shadowBlur = 0;
    if (now == null) return;
    for (const [k, q] of pv.pings) {   // pointers: a dot with a ring that pulses, fading out after a few seconds
      const age = now - q.t; if (age > 3500) { pv.pings.delete(k); continue; }
      const a = Math.min(1, (3500 - age) / 900), x = X(q.x), y = Y(q.y), c = PV_INK[q.c] || PV_INK[0], ph = (now % 1100) / 1100;
      g.globalAlpha = a; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 16; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill();
      g.shadowBlur = 0; g.strokeStyle = c; g.lineWidth = 3; g.globalAlpha = a * (1 - ph); g.beginPath(); g.arc(x, y, 12 + ph * 30, 0, 7); g.stroke();
      g.globalAlpha = a; g.lineWidth = 2; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.stroke();
      if (q.who) { g.font = '600 12px system-ui, sans-serif'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 4; g.textBaseline = 'top'; g.fillText(q.who, x + 14, y + 10); g.shadowBlur = 0; }
      g.globalAlpha = 1;
    }
  }
  function pvDraw() {
    const cv = $('#pvcv'), r = pvFit(), d = Math.min(2, devicePixelRatio || 1);
    const st = $('#pvstage'), W = st.clientWidth, H = st.clientHeight;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    if (!r) return;
    const f = pv.frz;
    if (f && f.img) { g.drawImage(f.img, r.x, r.y, r.w, r.h); }
    pvMarks(g, r, Math.max(3, Math.min(r.w, r.h) * 0.009), performance.now());
  }

  // ---------- tools ----------
  function pvSetTool(t) {
    if (!pv) return; pv.tool = t; $('#pvtext').hidden = true;
    for (const [id, k] of [['#pvtpoint', 'point'], ['#pvtpen', 'pen'], ['#pvtarrow', 'arrow'], ['#pvttext', 'text']]) $(id).classList.toggle('on', k === t);
    $('#pvcv').style.cursor = t === 'text' ? 'text' : 'crosshair';
  }
  for (const [id, k] of [['#pvtpoint', 'point'], ['#pvtpen', 'pen'], ['#pvtarrow', 'arrow'], ['#pvttext', 'text']]) $(id).addEventListener('click', () => pvSetTool(k));
  PV_INK.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pvdot'; b.style.background = c; b.setAttribute('aria-label', T('Color')); b.addEventListener('click', () => { if (!pv) return; pv.color = i; document.querySelectorAll('.pvdot').forEach((x, j) => x.classList.toggle('on', j === i)); }); $('#pvcolors').append(b); });
  let pvSent = 0;
  const pvSendDraft = end => { const m = pv && pv.draft; if (!m) return; sendTo(pv.L, { t: 'pvmk', i: m.id, k: m.k, c: m.c, p: m.p.slice(0, 1200), s: m.s || '' }); if (end) { pv.marks.set('me/' + m.id, Object.assign(m, { me: 1, at: Date.now() })); pv.draft = null; } };
  const cvp = $('#pvcv');
  cvp.addEventListener('pointerdown', e => {
    if (!pv) return; const p = pvAt(e); if (!p) return; e.preventDefault();
    if (pv.tool === 'text') { pvTextAt(e, p); return; }
    try { cvp.setPointerCapture(e.pointerId); } catch (_) {}
    if (pv.tool === 'point') { pv.pings.set('me', { x: p[0], y: p[1], c: pv.color, t: performance.now() }); sendTo(pv.L, { t: 'pvpt', x: p[0], y: p[1], c: pv.color }); pv.down = true; return; }
    pv.draft = { id: uid(), k: pv.tool, c: pv.color, p: pv.tool === 'arrow' ? [p[0], p[1], p[0], p[1]] : [p[0], p[1]] };
  });
  cvp.addEventListener('pointermove', e => {
    if (!pv) return; const now = performance.now();
    if (pv.tool === 'point' && pv.down) { const p = pvAt(e); if (!p) return; pv.pings.set('me', { x: p[0], y: p[1], c: pv.color, t: now }); if (now - pvSent > 40) { pvSent = now; sendTo(pv.L, { t: 'pvpt', x: p[0], y: p[1], c: pv.color }); } return; }
    const m = pv.draft; if (!m) return; const p = pvAt(e); if (!p) return;
    if (m.k === 'arrow') { m.p[2] = p[0]; m.p[3] = p[1]; }
    else { const n = m.p.length; if (Math.hypot(p[0] - m.p[n - 2], p[1] - m.p[n - 1]) < 25 || n >= 1200) return; m.p.push(p[0], p[1]); }
    if (now - pvSent > 60) { pvSent = now; pvSendDraft(false); }
  });
  const pvUp = e => {
    if (!pv) return;
    if (pv.down) { pv.down = false; const p = pvAt(e); if (p) sendTo(pv.L, { t: 'pvpt', x: p[0], y: p[1], c: pv.color }); return; }
    const m = pv.draft; if (!m) return;
    if (m.k === 'arrow' && Math.hypot(m.p[2] - m.p[0], m.p[3] - m.p[1]) < 120) { pv.draft = null; return; }   // too short: ignore
    pvSendDraft(true);
  };
  cvp.addEventListener('pointerup', pvUp); cvp.addEventListener('pointercancel', pvUp);
  // a short label: a small box appears where you tapped
  function pvTextAt(e, p) {
    const inp = $('#pvtext'), b = $('#pvstage').getBoundingClientRect();
    inp.value = ''; inp.hidden = false; inp._p = p;
    inp.style.left = Math.max(6, Math.min(b.width - 230, e.clientX - b.left - 110)) + 'px'; inp.style.top = Math.max(6, Math.min(b.height - 48, e.clientY - b.top - 20)) + 'px';
    setTimeout(() => inp.focus(), 0);
  }
  function pvTextDone(keep) {
    const inp = $('#pvtext'); if (inp.hidden) return; inp.hidden = true;
    const s = inp.value.trim().slice(0, 60); if (!keep || !s || !pv || !inp._p) return;
    pv.draft = { id: uid(), k: 'text', c: pv.color, p: inp._p.slice(), s }; pvSendDraft(true);
  }
  $('#pvtext').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pvTextDone(true); } else if (e.key === 'Escape') pvTextDone(false); });
  $('#pvtext').addEventListener('blur', () => pvTextDone(true));
  $('#pvundo').addEventListener('click', () => {
    if (!pv) return; const mine = [...pv.marks.entries()].filter(([k]) => k.startsWith('me/')).sort((a, b) => a[1].at - b[1].at).pop();
    if (!mine) return; pv.marks.delete(mine[0]); sendTo(pv.L, { t: 'pvundo', i: mine[1].id });
  });
  $('#pvclear').addEventListener('click', () => { if (!pv) return; pv.marks.clear(); pv.draft = null; sendTo(pv.L, { t: 'pvclr' }); });
  function gotPvPt(L, m) { if (!pv || pv.L !== L) return; pv.pings.set(L.id, { x: pvNum(m.x), y: pvNum(m.y), c: Math.max(0, Math.min(4, m.c | 0)), t: performance.now(), who: nameOf(L) }); }
  function gotPvMk(L, m) {
    if (!pv || pv.L !== L || !['pen', 'arrow', 'text'].includes(m.k) || !Array.isArray(m.p)) return;
    const id = String(m.i).slice(0, 24), p = m.p.slice(0, 1200).map(pvNum); if (p.length % 2) p.pop();
    pv.marks.set(L.id + '/' + id, { id, k: m.k, c: Math.max(0, Math.min(4, m.c | 0)), p, s: m.k === 'text' ? String(m.s || '').slice(0, 60) : '', at: Date.now() });
  }
  function gotPvUndo(L, m) { if (pv && pv.L === L) pv.marks.delete(L.id + '/' + String(m.i).slice(0, 24)); }
  function gotPvClr(L) { if (pv && pv.L === L) { pv.marks.clear(); pv.draft = null; } }

  // ---------- freeze: whoever presses it sends the exact picture they see, so both screens hold the same still ----------
  $('#pvfreeze').addEventListener('click', async () => {
    if (!pv) return;
    if (pv.frz) { pv.frz = null; pv.marks.clear(); pv.draft = null; sendTo(pv.L, { t: 'pvfrz', on: 0 }); pvRender(); return; }
    const v = $('#pvvid'); if (!v.videoWidth) { note(T('Wait for the picture to start, then try again.')); return; }
    const sc = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', 0.82), id = uid(), img = new Image(); img.src = url;
    pv.frz = { id, w: c.width, h: c.height, img, mine: true }; pv.marks.clear(); pv.draft = null; pvRender();
    const L = pv.L, parts = []; for (let i = 0; i < url.length; i += 30000) parts.push(url.slice(i, i + 30000));
    sendTo(L, { t: 'pvfrz', on: 1, f: id, n: parts.length, w: c.width, h: c.height });
    for (let i = 0; i < parts.length; i++) {
      const dc = L.conn && L.conn.dataChannel;
      for (let k = 0; k < 400 && dc && dc.bufferedAmount > 256 * 1024; k++) await new Promise(r => setTimeout(r, 25));
      if (!pv || !pv.frz || pv.frz.id !== id) return;
      sendTo(L, { t: 'pvfp', f: id, i, d: parts[i] });
    }
  });
  function gotPvFrz(L, m) {
    if (!pv || pv.L !== L) return;
    pv.marks.clear(); pv.draft = null;
    if (!m.on) { pv.frz = null; pvRender(); return; }
    const n = Math.max(1, Math.min(200, m.n | 0));
    pv.frz = { id: String(m.f).slice(0, 24), w: Math.max(1, Math.min(4096, m.w | 0)), h: Math.max(1, Math.min(4096, m.h | 0)), parts: new Array(n), got: 0, img: null };
    pvRender();
  }
  function gotPvFp(L, m) {
    const f = pv && pv.L === L && pv.frz; if (!f || f.img || f.id !== String(m.f).slice(0, 24)) return;
    const i = m.i | 0; if (i < 0 || i >= f.parts.length || f.parts[i] != null || typeof m.d !== 'string') return;
    f.parts[i] = m.d; f.got++;
    if (f.got < f.parts.length) return;
    const url = f.parts.join(''); f.parts = null;
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(url)) { pv.frz = null; pvRender(); return; }
    const img = new Image(); img.onload = () => { if (pv && pv.frz === f) { f.img = img; pvRender(); } }; img.src = url;
  }

  // ---------- save the picture with the marks on it ----------
  $('#pvsave').addEventListener('click', async () => {
    if (!pv) return; const f = pv.frz, v = $('#pvvid');
    const w = f ? f.w : v.videoWidth, h = f ? f.h : v.videoHeight;
    if (!w || !h || (f && !f.img)) { note(T('Wait for the picture to start, then try again.')); return; }
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.drawImage(f ? f.img : v, 0, 0, w, h); pvMarks(g, { x: 0, y: 0, w, h }, Math.max(3, Math.min(w, h) * 0.009), null);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9)); if (!blob) return;
    const d = new Date(), z = n => String(n).padStart(2, '0'), name = `Telegrf picture ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}-${z(d.getMinutes())}.jpg`;
    if (!pv.mine) sendTo(pv.L, { t: 'pvsaved' });
    if (NATIVE) { try { const r = await nativeSavePhoto({ name, blob }); note(T('Saved to {0}.', r.location || T('Downloads'))); } catch (_) { note(T("Couldn't save the picture. Check that the phone has free space."), 'warn'); } return; }
    const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000); note(T('Saved "{0}".', name));
  });
  function gotPvSaved(L) { if (pv && pv.L === L && pv.mine) sysLine(T('{0} saved a marked picture from your camera.', nameOf(L)), true); }
  addEventListener('resize', () => { if (pv) $('#pvtext').hidden = true; });
  window.__cherPv = () => pv && { mine: pv.mine, tool: pv.tool, fit: pvFit(), pings: [...pv.pings.entries()].map(([k, q]) => [k, q.x, q.y]), marks: [...pv.marks.values()].map(m => [m.k, m.p.length, m.s || '']), frz: pv.frz ? { w: pv.frz.w, h: pv.frz.h, img: !!pv.frz.img } : null, tip: $('#pvtip').hidden ? '' : $('#pvtiptext').textContent, ask: pv.ask };

  // ======================= v94: help and support =======================
  // Settings → Help and support: the user guide (www/guide.js, searchable, translated on this device if wanted), a quick
  // check of what might be wrong, a form to report a problem or idea, and the replies to those requests. Requests go to
  // the website (the owner answers them on the admin page). Device details are only sent if the person leaves them ticked,
  // and never include messages. Each request's secret key stays on this phone; only this phone can read the replies.
  const TK_KEY = 'cher-tickets';
  const myTickets = () => { try { const a = JSON.parse(localStorage.getItem(TK_KEY) || '[]'); return Array.isArray(a) ? a.filter(t => t && /^T-[A-Z2-9]{6}$/.test(t.id) && t.key) : []; } catch (_) { return []; } };
  const saveTickets = a => { try { localStorage.setItem(TK_KEY, JSON.stringify(a.slice(0, 30))); } catch (_) {} };
  const appVersion = () => (($('.ver') && $('.ver').textContent) || '').replace(/\D+/g, '') || '?';
  const fmtWhen = iso => { try { return new Date(iso).toLocaleString(UI === 'jam' ? 'en' : UI, { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; } };
  function hsOpen(id) { $('#settings').hidden = true; $(id).hidden = false; const s = $(id).querySelector('.sheet'); if (s) s.scrollTop = 0; }
  $('#hsguide').addEventListener('click', () => guideOpen());
  $('#hsfix').addEventListener('click', () => fixOpen());
  $('#hsreport').addEventListener('click', () => tkFormOpen());
  $('#hsmine').addEventListener('click', () => tkListOpen());
  $('#fixreport').addEventListener('click', () => { $('#fixsheet').hidden = true; tkFormOpen('bug'); });

  // ---------- the guide ----------
  let guideReady = null, guideTr = null;   // guideTr: { lang, map: Map(english -> translated) }
  function guideLoad() {
    if (window.TELEGRF_GUIDE) return Promise.resolve(window.TELEGRF_GUIDE);
    if (!guideReady) guideReady = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'guide.js'; s.onload = () => window.TELEGRF_GUIDE ? res(window.TELEGRF_GUIDE) : rej(new Error('guide')); s.onerror = () => { guideReady = null; rej(new Error('guide')); }; document.head.append(s); });
    return guideReady;
  }
  const gtx = s => guideTr && guideTr.map.get(s) || s;
  function guideRender(into, sections, open) {
    into.innerHTML = '';
    for (const s of sections) {
      const d = el('details', 'gsec'); d.dataset.id = s.id; if (open) d.open = true;
      const sm = el('summary', '', gtx(s.title)); d.append(sm);
      if (s.intro) d.append(el('p', 'gintro', gtx(s.intro)));
      for (const it of s.items) { const box = el('div', 'gitem'); box.append(el('h4', '', gtx(it.h)), el('p', '', gtx(it.p))); box._text = (it.h + ' ' + it.p + ' ' + gtx(it.h) + ' ' + gtx(it.p)).toLowerCase(); d.append(box); }
      into.append(d);
    }
  }
  async function guideOpen() {
    hsOpen('#guidesheet');
    const body = $('#guidebody'), q = $('#guideq'); q.value = ''; $('#guidecount').textContent = '';
    if (!window.TELEGRF_GUIDE) body.innerHTML = '<p class="hint">' + T('Loading…') + '</p>';
    let g; try { g = await guideLoad(); } catch (_) { body.innerHTML = ''; body.append(el('p', 'hint', T("Couldn't load the guide. Check the internet connection and try again."))); return; }
    guideRender(body, g.sections.filter(s => !s.owner), false);
    const canTr = TR_OK && UI !== 'en' && UI !== 'jam';
    const tb = $('#guidetr'); tb.hidden = !canTr || !!(guideTr && guideTr.lang === UI); tb.disabled = false; tb.textContent = T('Show in {0}', langName(UI));
  }
  $('#guideq').addEventListener('input', () => {
    const q = $('#guideq').value.trim().toLowerCase(), body = $('#guidebody'); let n = 0;
    for (const d of body.querySelectorAll('.gsec')) {
      let any = false;
      for (const it of d.querySelectorAll('.gitem')) { const hit = !q || it._text.includes(q); it.hidden = !hit; if (hit) { any = true; n++; } }
      d.hidden = !!q && !any; d.open = !!q && any;
      const intro = d.querySelector('.gintro'); if (intro) intro.hidden = !!q;
    }
    $('#guidecount').textContent = q ? (n ? T('{0} matching topics', n) : T('Nothing found. Try another word, or report a problem below.')) : '';
  });
  $('#guidetr').addEventListener('click', async () => {
    const g = window.TELEGRF_GUIDE; if (!g) return; const to = UI, b = $('#guidetr');
    const parts = []; for (const s of g.sections.filter(x => !x.owner)) { parts.push(s.title); if (s.intro) parts.push(s.intro); for (const it of s.items) parts.push(it.h, it.p); }
    const map = new Map(); b.disabled = true;
    for (let i = 0; i < parts.length; i++) {
      b.textContent = T('Translating on this device… {0} of {1}', i + 1, parts.length);
      try { const out = await trCall('translate', 'en', to, parts[i]); if (typeof out === 'string' && out.trim()) map.set(parts[i], out.trim()); }
      catch (e) { b.disabled = false; b.textContent = T('Show in {0}', langName(to)); note(T("Couldn't translate the guide. Check the internet connection (the language pack downloads once)."), 'warn'); return; }
      if ($('#guidesheet').hidden) { b.disabled = false; b.textContent = T('Show in {0}', langName(to)); return; }
    }
    guideTr = { lang: to, map }; b.hidden = true; guideRender($('#guidebody'), g.sections.filter(s => !s.owner), false);
  });
  $('#guidepdf').addEventListener('click', e => {
    const url = (CFG.SITE_URL || location.origin).replace(/\/+$/, '') + '/guide.pdf';
    if (NATIVE) { e.preventDefault(); try { window.open(url, '_system'); } catch (_) { location.href = url; } }
    else $('#guidepdf').href = url;
  });

  // ---------- fix a problem: a quick check ----------
  let fixResults = [];
  function fixRow(state, title, text, btn) {
    const li = el('li', 'fixrow ' + state), ic = el('span', 'fixic', state === 'ok' ? '✓' : state === 'bad' ? '!' : state === 'wait' ? '…' : 'i');
    const tx = el('div', 'fixtx'); tx.append(el('b', '', title)); if (text) tx.append(el('small', '', text));
    li.append(ic, tx); if (btn) { const b = el('button', 'quiet', btn[0]); b.type = 'button'; b.addEventListener('click', () => btn[1](li, b)); li.append(b); }
    return li;
  }
  async function permState(name) { try { return (await navigator.permissions.query({ name })).state; } catch (_) { return 'unknown'; } }
  async function fixOpen() {
    hsOpen('#fixsheet');
    const list = $('#fixlist'); list.innerHTML = ''; $('#fixrun').disabled = false;
    try { const g = await guideLoad(); const tr = g.sections.find(s => s.id === 'trouble'); if (tr) guideRender($('#fixcommon'), [Object.assign({}, tr, { title: T('Common problems and fixes') })], false); } catch (_) {}
  }
  $('#fixrun').addEventListener('click', fixRun);
  async function fixRun() {
    const list = $('#fixlist'), b = $('#fixrun'); b.disabled = true; list.innerHTML = ''; fixResults = [];
    const add = (state, k, title, text, btn) => { fixResults.push({ k, state }); list.append(fixRow(state, title, text, btn)); };
    // 1. internet and the Telegrf service
    let svc = null; const t0 = performance.now();
    try { svc = await ctrlFetch('/api/flags', null, 8000); } catch (_) {}
    const ms = Math.round(performance.now() - t0);
    if (!navigator.onLine) add('bad', 'net', T('No internet connection'), T('Turn on Wi-Fi or mobile data, then run the check again.'));
    else if (svc && svc.ok) add('ok', 'net', T('Internet and Telegrf service'), T('Working ({0} ms).', ms) + (svc.j && svc.j.maintenance ? ' ' + svc.j.maintenance : '') + (svc.j && svc.j.connections === false ? ' ' + T('New connections are paused right now. Try again later.') : ''));
    else add('bad', 'net', T("Can't reach Telegrf"), T('Your internet may be blocking it. Try switching between Wi-Fi and mobile data. On work or school Wi-Fi, try mobile data.'));
    // 2. the phone book (finding other devices)
    if (peer && peer.open) add('ok', 'pb', T('Phone book'), T('Connected. Other people can reach your code and number.'));
    else add('bad', 'pb', T('Phone book'), T("Not connected right now, so people can't reach you. Telegrf keeps trying; if this lasts, close Telegrf and open it again."));
    // 3. camera and microphone (only tested when the person taps Test)
    for (const [k, name, title] of [['cam', 'camera', T('Camera')], ['mic', 'microphone', T('Microphone')]]) {
      const st = await permState(name);
      const test = async (li, btn) => {
        btn.disabled = true; btn.textContent = T('Testing…');
        let s = null; try { s = await navigator.mediaDevices.getUserMedia(k === 'cam' ? { video: true } : { audio: AUDIO_C }); } catch (e) {
          li.replaceWith(fixRow('bad', title, e && e.name === 'NotAllowedError' ? T('Blocked. Allow it for Telegrf in your phone or browser settings, then try again.') : e && e.name === 'NotFoundError' ? T('No {0} was found on this device.', title.toLowerCase()) : T('Another app may be using it. Close other apps and try again.'))); return; }
        if (k === 'mic') {
          btn.textContent = T('Say something…');
          let peak = 0; try { const ac = audioCtx(), src = ac.createMediaStreamSource(s), an = ac.createAnalyser(); an.fftSize = 512; src.connect(an); const buf = new Float32Array(512); const end = performance.now() + 3000;
            while (performance.now() < end) { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); peak = Math.max(peak, m); await new Promise(r => setTimeout(r, 60)); } src.disconnect(); } catch (_) {}
          s.getTracks().forEach(t => t.stop());
          li.replaceWith(fixRow(peak > 0.02 ? 'ok' : 'warn', title, peak > 0.02 ? T('Working. Telegrf heard you.') : T("Allowed, but Telegrf didn't hear anything. Check that the microphone isn't covered or muted, and that a headset isn't connected.")));
        } else {
          const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = s; v.className = 'fixcam'; li.append(v); v.play().catch(() => {});
          await new Promise(r => setTimeout(r, 2500)); const ok = v.videoWidth > 0; s.getTracks().forEach(t => t.stop());
          li.replaceWith(fixRow(ok ? 'ok' : 'warn', title, ok ? T('Working.') : T("Allowed, but no picture came through. Close other apps that use the camera and try again.")));
        }
      };
      if (st === 'denied') add('bad', k, title, T('Blocked. Allow it for Telegrf in your phone or browser settings, then try again.'));
      else add(st === 'granted' ? 'ok' : 'info', k, title, st === 'granted' ? T('Allowed. Tap Test to check it works.') : T('Tap Test to check it. Telegrf will ask for permission.'), [T('Test'), test]);
    }
    // 4. sound out
    add('info', 'spk', T('Sound'), T('Tap Play to hear a test beep. If you hear nothing, check the volume and silent switch, and Settings → Volume.'), [T('Play'), () => { try { $('#testbeep').click(); } catch (_) {} }]);
    // 5. ringing and notifications
    const ringOn = store.get('cher-ring') === '1', np = window.Notification ? Notification.permission : 'unsupported';
    if (!ringOn) add('info', 'ring', T('Ringing when Telegrf is closed'), T('Off. Turn on Ring me when Telegrf is closed in Settings if you want calls to ring this phone.'));
    else if (np === 'denied') add('bad', 'ring', T('Ringing when Telegrf is closed'), T('Notifications are blocked, so this phone can\'t ring. Allow notifications for Telegrf in your settings.'));
    else add('ok', 'ring', T('Ringing when Telegrf is closed'), T('On.'));
    // 6. storage space
    try { const e = await navigator.storage.estimate(); const free = (e.quota || 0) - (e.usage || 0);
      if (e.quota) add(free < 200e6 ? 'warn' : 'ok', 'disk', T('Storage space'), free < 200e6 ? T('Low on space ({0} free for Telegrf). Saving files, PDFs and language packs may fail.', fmtSize(free)) : T('{0} free for Telegrf.', fmtSize(free))); } catch (_) {}
    // 7. translation
    add(TR_OK ? 'ok' : 'warn', 'tr', T('Translation'), TR_OK ? T('Available on this device.') : T("This browser can't translate on the device. Try Chrome, or the Android app."));
    add('info', 'ver', T('Version'), T('Telegrf {0}', appVersion()) + (NATIVE ? ' · ' + T('app') : ' · ' + T('website')));
    b.disabled = false; b.textContent = T('Run the check again');
  }

  // ---------- device details (what's sent with a request, only if ticked) ----------
  async function diagnostics() {
    const d = { version: appVersion(), app: NATIVE ? 'app' : 'website', device: navigator.userAgent.slice(0, 300), appLanguage: UI, readLanguage: myLang,
      screen: screen.width + 'x' + screen.height + ' @' + (devicePixelRatio || 1), online: navigator.onLine,
      network: navigator.connection ? navigator.connection.effectiveType || '' : '', homeScreen: !!(matchMedia && matchMedia('(display-mode: standalone)').matches),
      inCall: !!inSession, people: inSession ? members().length : 0, video: !!vid, phoneBook: !!(peer && peer.open), translationOk: TR_OK,
      camera: await permState('camera'), microphone: await permState('microphone'), notifications: window.Notification ? Notification.permission : 'unsupported',
      ringing: store.get('cher-ring') === '1', time: new Date().toISOString() };
    try { d.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) {}
    if (fixResults.length) d.check = fixResults.map(r => r.k + ':' + r.state).join(' ');
    return d;
  }

  // ---------- report a problem or idea ----------
  let tkShot = null;   // JPEG data URL of the attached screenshot
  async function tkFormOpen(cat) {
    hsOpen('#tksheet');
    $('#tkcat').value = cat || $('#tkcat').value || 'bug'; $('#tkstatus').textContent = ''; $('#tksend').disabled = false;
    $('#tkdiagpre').textContent = JSON.stringify(await diagnostics(), null, 1);
  }
  $('#tkshotbtn').addEventListener('click', () => $('#tkshotfile').click());
  $('#tkshotfile').addEventListener('change', async () => {
    const f = $('#tkshotfile').files && $('#tkshotfile').files[0]; $('#tkshotfile').value = ''; if (!f) return;
    try {
      const bmp = await createImageBitmap(f), sc = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      let q = 0.82, url = c.toDataURL('image/jpeg', q); while (url.length > 1000000 && q > 0.4) { q -= 0.12; url = c.toDataURL('image/jpeg', q); }
      tkShot = url; $('#tkshotimg').src = url; $('#tkshotprev').hidden = false; $('#tkshotbtn').hidden = true;
    } catch (_) { note(T("Couldn't use that picture. Try another one."), 'warn'); }
  });
  $('#tkshotdel').addEventListener('click', () => { tkShot = null; $('#tkshotprev').hidden = true; $('#tkshotimg').removeAttribute('src'); $('#tkshotbtn').hidden = false; });
  $('#tkdiag').addEventListener('change', () => { $('#tkdiagwrap').classList.toggle('off', !$('#tkdiag').checked); });
  $('#tksend').addEventListener('click', async () => {
    const text = $('#tktext').value.trim(), st = $('#tkstatus');
    if (text.length < 5) { st.textContent = T('Tell us a little about what happened.'); $('#tktext').focus(); return; }
    const email = $('#tkemail').value.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { st.textContent = T("That email address doesn't look right."); $('#tkemail').focus(); return; }
    $('#tksend').disabled = true; st.textContent = T('Sending…');
    const body = { cat: $('#tkcat').value, subject: $('#tksubject').value.trim(), text, email, dk: DEVICE_KEY || '' };
    if ($('#tkdiag').checked) body.diag = await diagnostics();
    if (tkShot) body.img = tkShot;
    let r = null; try { r = await ctrlFetch('/api/support/new', body, 30000); } catch (_) {}
    $('#tksend').disabled = false;
    if (!r || !r.ok || !r.j.id) { st.textContent = r && r.status === 429 ? T("You've sent several requests already. Please wait an hour, or email us.") : T("Couldn't send it. Check the internet connection and try again, or email us."); return; }
    const all = myTickets(); all.unshift({ id: r.j.id, key: r.j.key, subject: body.subject || text.slice(0, 60), at: r.j.ticket.at, seen: r.j.ticket.at, t: r.j.ticket }); saveTickets(all);
    $('#tktext').value = ''; $('#tksubject').value = ''; $('#tkshotdel').click();
    note(T('Sent. Your request number is {0}. The reply will show up under My requests.', r.j.id));
    $('#tksheet').hidden = true; tkListOpen(r.j.id);
  });

  // ---------- my requests and the replies ----------
  const TK_STATUS = { open: 'Waiting for a reply', answered: 'Answered', closed: 'Closed' };
  const tkLatestReply = t => { const a = (t && t.msgs || []).filter(m => m.w === 'a'); return a.length ? a[a.length - 1].at : ''; };
  async function tkRefresh() {
    const all = myTickets(); if (!all.length) return all;
    let r = null; try { r = await ctrlFetch('/api/support/get', { list: all.map(t => ({ id: t.id, key: t.key })) }, 10000); } catch (_) {}
    if (r && r.ok && Array.isArray(r.j.tickets)) {
      for (const x of r.j.tickets) { const t = all.find(y => y.id === x.id); if (!t) continue; if (x.gone) t.gone = 1; else { t.t = x; t.gone = 0; } }
      saveTickets(all); try { store.set('cher-tkcheck', String(Date.now())); } catch (_) {}
    }
    tkDot(); return all;
  }
  function tkDot() { const n = myTickets().filter(t => t.t && tkLatestReply(t.t) > (t.seen || '')).length; $('#hsminedot').hidden = !n; $('#hsminedot').textContent = n ? String(n) : ''; document.body.classList.toggle('tkreply', n > 0); return n; }
  async function tkListOpen(openId) {
    hsOpen('#mytksheet'); $('#tkthread').hidden = true; $('#tklistwrap').hidden = false;
    const list = $('#tklist'); list.innerHTML = '';
    const draw = all => {
      list.innerHTML = '';
      if (!all.length) { list.append(el('p', 'hint', T("You haven't sent any requests yet."))); return; }
      for (const t of all) {
        const b = el('button', 'tkrow'); b.type = 'button';
        const st = t.gone ? 'closed' : (t.t && t.t.status) || 'open', fresh = t.t && tkLatestReply(t.t) > (t.seen || '');
        const top = el('span', 'tktop'); top.append(el('b', '', t.subject || t.id), el('span', 'tkchip ' + st + (fresh ? ' new' : ''), fresh ? T('New reply') : T(TK_STATUS[st])));
        b.append(top, el('small', '', t.id + ' · ' + fmtWhen((t.t && t.t.upd) || t.at)));
        b.addEventListener('click', () => tkThread(t.id)); list.append(b);
      }
    };
    draw(myTickets()); const all = await tkRefresh(); draw(all);
    if (openId) tkThread(openId);
  }
  function tkThread(id) {
    const all = myTickets(), t = all.find(x => x.id === id); if (!t) return;
    $('#tklistwrap').hidden = true; const box = $('#tkthread'); box.hidden = false;
    $('#tkthtitle').textContent = t.subject || t.id; $('#tkthid').textContent = t.id;
    const th = $('#tkmsgs'); th.innerHTML = '';
    if (t.gone) th.append(el('p', 'hint', T('This request was closed and removed.')));
    for (const m of (t.t && t.t.msgs) || []) {
      if (m.w === 's') { th.append(el('p', 'tksys', T('You marked this as solved · {0}', fmtWhen(m.at)))); continue; }
      const b = el('div', 'tkmsg ' + (m.w === 'a' ? 'them' : 'me')); b.append(el('small', '', (m.w === 'a' ? T('Telegrf support') : T('You')) + ' · ' + fmtWhen(m.at)), el('p', '', m.t)); th.append(b);
    }
    const st = t.gone ? 'closed' : (t.t && t.t.status) || 'open';
    $('#tkstate').textContent = T(TK_STATUS[st]);
    $('#tkreplywrap').hidden = !!t.gone; $('#tkclose').hidden = st === 'closed' || !!t.gone;
    $('#tkreplytext').value = ''; $('#tkreplystatus').textContent = '';
    if (t.t) { t.seen = tkLatestReply(t.t) || t.seen; saveTickets(all); tkDot(); }
    box.dataset.id = id;
  }
  $('#tkback').addEventListener('click', () => tkListOpen());
  $('#tkreplysend').addEventListener('click', async () => {
    const id = $('#tkthread').dataset.id, all = myTickets(), t = all.find(x => x.id === id), text = $('#tkreplytext').value.trim(); if (!t || !text) return;
    $('#tkreplysend').disabled = true; $('#tkreplystatus').textContent = T('Sending…');
    let r = null; try { r = await ctrlFetch('/api/support/reply', { id: t.id, key: t.key, text }, 15000); } catch (_) {}
    $('#tkreplysend').disabled = false;
    if (!r || !r.ok) { $('#tkreplystatus').textContent = T("Couldn't send it. Check the internet connection and try again."); return; }
    t.t = r.j.ticket; saveTickets(all); tkThread(id);
  });
  $('#tkclose').addEventListener('click', async () => {
    const id = $('#tkthread').dataset.id, all = myTickets(), t = all.find(x => x.id === id); if (!t) return;
    let r = null; try { r = await ctrlFetch('/api/support/close', { id: t.id, key: t.key }, 15000); } catch (_) {}
    if (r && r.ok) { t.t = r.j.ticket; saveTickets(all); tkThread(id); note(T('Thanks! Marked as solved.')); }
  });
  // now and then (at most every half hour), look for new replies so a dot can show on Help and support
  async function tkCheckSoon() {
    if (!myTickets().some(t => !t.gone && !(t.t && t.t.status === 'closed'))) return;
    const last = +(store.get('cher-tkcheck') || 0); if (Date.now() - last < 30 * 60000) { tkDot(); return; }
    const before = tkDot(); await tkRefresh(); if (tkDot() > before) note(T('Telegrf support replied to your request. Open Settings → Help and support → My requests.'));
  }
  setTimeout(tkCheckSoon, 8000); setInterval(tkCheckSoon, 31 * 60000);
  window.__cherSupport = { refresh: tkRefresh, tickets: myTickets, diag: diagnostics, fix: () => fixResults };
  $('#guidereport').addEventListener('click', () => { $('#guidesheet').hidden = true; tkFormOpen('help'); });
  $('#tknew').addEventListener('click', () => { $('#mytksheet').hidden = true; tkFormOpen(); });
  $('#helplink').addEventListener('click', () => { openSettings(); setTimeout(() => { try { $('#hshead').open = true; $('#hshead').scrollIntoView({ block: 'start' }); } catch (_) {} }, 60); });

  // ---------- Showtime (was Active): going live ----------
  // One phone goes live with its camera; anyone with its code or link can watch (up to the owner's limit).
  // Video goes straight from the phone to each viewer, one way. Viewers never connect to each other: their
  // comments and hearts go to the phone that's live, which passes them on. Viewers are let in without asking,
  // but blocked devices and devices without a pass are still turned away, and the person live can block anyone.
  const actWatching = () => members().filter(L => !L.relinking).length;   // someone reconnecting doesn't hold a place
  const ACT_MAX = () => Math.max(1, Math.min(20, Math.round(+flags.activeMax) || 5));
  const actOk = () => VID_OK && flags.active !== false && flags.video !== false;
  const actList = $('#actmsgs');
  let heartSent = 0, heartRelay = [];
  function actHello() { return act && act.host ? 1 : undefined; }
  async function goActive(e, broadcast) {
    if (act || inSession || !actOk()) return;
    if (!peer || !peer.open) { reconnectNow(); note(T('Reconnecting to the pairing service. Try again in a few seconds.')); return; }
    unlockAudio();
    const btn = $('#goactive'); btn.disabled = true;
    let local;
    try { local = fxCam(await navigator.mediaDevices.getUserMedia({ video: camConstraints('user'), audio: AUDIO_C })); }
    catch (e) { btn.disabled = false; mediaError(e, true); return; }
    btn.disabled = false;
    if (act || inSession) { local.getTracks().forEach(t => t.stop()); return; }
    act = { host: true, local, facing: 'user', mic: true, calls: new Map(), started: Date.now(), lastMsg: new Map(), ask: store.get('cher-actask') !== '0' };
    if (broadcast && window.TelegrfBroadcast && TelegrfBroadcast.ok()) {
      // v107 Broadcast mode: viewers get the picture with the graphics drawn in
      const cam = local, a = act;
      a.cam = cam;
      a.bc = TelegrfBroadcast.start({
        where: 'active', shape: store.get('cher-bc-shape') || (NATIVE || MOBILE_WEB ? 'v' : 'h'),
        sources: () => [{ id: 'me', stream: a.cam, name: myName.trim() || T('You'), me: true }],
        audio: () => a.local.getAudioTracks(),
        onShape: sh => { store.set('cher-bc-shape', sh); a.bc.setShape(sh); }
      });
      if (a.bc.track) a.local = new MediaStream([a.bc.track, ...cam.getAudioTracks()]);
      else { TelegrfBroadcast.stop(); a.bc = null; }
    }
    inSession = true; awake(true); note('');
    showActive();
    actSys(act.bc ? T('You are broadcasting. Share your code so people can watch. Tap Broadcast controls for banners, names and more.') : T("You're live on Showtime. Share your code so people can watch."));
    $('#actinvite').hidden = false;
  }
  // A viewer: the phone they connected to said it's live.
  function startWatching(L) {
    act = { host: false, L, started: Date.now() };
    inSession = true; awake(true); note(''); setConnecting(false);
    showActive();
    actSys(T('You joined {0}\'s Showtime stream.', nameOf(L)));
  }
  function showActive() {
    const v = $('#actvideo');
    document.body.classList.add('acting');
    $('#actview').hidden = false; $('#actended').hidden = true; $('#actsound').hidden = true;
    actList.innerHTML = '';
    $('#actflip').hidden = !act.host; $('#actfx').hidden = !act.host || !FX; $('#actmic').hidden = !act.host; $('#actheart').hidden = act.host;
    $('#actbc').hidden = !(act.host && act.bc); document.body.classList.toggle('bcasting', !!(act.host && act.bc)); if (act.host) document.body.classList.remove('bcwatch'); vfit(v);
    $('#actcount').disabled = !act.host;
    $('#actcode').textContent = fmtCode(myCode);
    $('#actcodechip').hidden = !act.host; $('#actcodechip').textContent = T('Code {0}', fmtCode(myCode));
    $('#actask').checked = !!(act.host && act.ask);
    $('#actshare').hidden = !shareLink();
    $('#actclose').setAttribute('aria-label', act.host ? T('End Showtime') : T('Leave'));
    if (act.host) { v.muted = true; v.srcObject = act.local; v.classList.toggle('mirror', !act.bc); v.play().catch(() => {}); }
    else { v.srcObject = null; v.classList.remove('mirror'); }
    kbCheck();
    renderActive();
  }
  function renderActive() {
    if (!act) return;
    const who = act.host ? null : act.L;
    $('#actname').textContent = act.host ? (myName.trim() || T('You')) : nameOf(who);
    const av = $('#actav'), big = $('#actbig'), photo = act.host ? myPhoto : who && who.photo, name = act.host ? myName : who && who.user;
    for (const el of [av, big]) {
      el.textContent = '';
      if (photo) { const im = document.createElement('img'); im.src = photo; im.alt = ''; el.append(im); } else el.textContent = initialsOf(name) || '•';
    }
    const n = act.host ? actWatching() : (act.count || 0);
    $('#actn').textContent = String(n);
    $('#actcount').setAttribute('aria-label', T('{0} watching', n));
    const showVid = act.host || !!act.remote;
    $('#actnovideo').hidden = showVid;
    $('#actwait').textContent = act.host ? '' : T('Connecting to the stream…');
    $('#actmic').setAttribute('aria-pressed', act.host && act.mic ? 'true' : 'false');
  }
  // One line in the floating chat.
  function actLine(name, text, opts) {
    const o = opts || {};
    const li = document.createElement('li'); li.className = 'actmsg' + (o.me ? ' me' : '') + (o.host ? ' host' : '');
    const av = document.createElement('span'); av.className = 'aav'; av.setAttribute('aria-hidden', 'true');
    if (o.photo) { const im = document.createElement('img'); im.src = o.photo; im.alt = ''; av.append(im); } else av.textContent = initialsOf(name) || '•';
    if (o.L) { av.title = name; av.addEventListener('click', () => openPerson(o.L)); }
    const tx = document.createElement('span'); tx.className = 'atext';
    const b = document.createElement('b'); b.textContent = name;
    const body = document.createElement('span'); body.dir = 'auto'; linkify(body, text);
    tx.append(b, body); li.append(av, tx); li._body = body;
    addActItem(li);
    if (!o.me && o.lang !== undefined) translateBubble(li, text, o.lang);
    return li;
  }
  function actSys(text, fade) { const li = document.createElement('li'); li.className = 'actmsg sys'; li.textContent = text; addActItem(li); if (fade) fadeAway(li); }
  function addActItem(li) {
    const atEnd = actList.scrollHeight - actList.scrollTop - actList.clientHeight < 40;
    actList.append(li);
    while (actList.children.length > 80) actList.firstChild.remove();
    if (atEnd) actList.scrollTop = actList.scrollHeight;
    actList.classList.toggle('scrolled', actList.scrollTop > 4);
  }
  actList.addEventListener('scroll', () => actList.classList.toggle('scrolled', actList.scrollTop > 4), { passive: true });
  function actSend(text) {
    text = text.trim().slice(0, 300); if (!text || !act) return;
    actLine(act.host ? (myName.trim() || T('You')) : T('You'), text, { me: true, host: act.host, photo: myPhoto });
    if (act.host) sendAll({ t: 'ac', x: text, lang: writeLang(), host: 1 });
    else sendTo(act.L, { t: 'ac', x: text, lang: writeLang() });
  }
  function gotAct(L, m) {
    if (!act || typeof m.x !== 'string' || !m.x.trim()) return;
    const text = m.x.slice(0, 300), lang = typeof m.lang === 'string' ? m.lang.slice(0, 12) : L.lang;
    if (act.host) {
      // A viewer's comment: at most one a second each; show it, then pass it on to everyone else.
      const now = Date.now(); if (now - (act.lastMsg.get(L.id) || 0) < 900) return; act.lastMsg.set(L.id, now);
      const name = nameOf(L);
      actLine(name, text, { L, photo: L.photo, lang });
      for (const M of members()) if (M !== L) sendTo(M, { t: 'ac', x: text, lang, n: name });
      return;
    }
    if (L !== act.L) return;
    if (m.host) actLine(nameOf(L), text, { host: true, photo: L.photo, lang });
    else actLine(String(m.n || T('Someone')).slice(0, 40), text, { lang });
  }
  // Hearts float up the right side. Each phone caps how many it sends and passes on.
  function spawnHeart() {
    const box = $('#acthearts'); if (box.childElementCount > 24) return;
    const h = document.createElement('span'); h.className = 'aheart';
    const hue = [350, 340, 330, 15, 280][Math.floor(Math.random() * 5)];
    h.style.setProperty('--dx', Math.round(Math.random() * 50 - 25) + 'px'); h.style.left = (35 + Math.random() * 30) + '%';
    h.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15.3 3.5 9.2A4.7 4.7 0 0 1 12 6.6a4.7 4.7 0 0 1 8.5 2.6c0 6.1-8.5 11.3-8.5 11.3Z" fill="hsl(' + hue + ' 90% 60%)"/></svg>';
    box.append(h); setTimeout(() => h.remove(), 2700);
  }
  function sendHeart() {
    if (!act || act.host) return;
    spawnHeart();
    const now = Date.now(); if (now - heartSent < 250) return; heartSent = now;
    sendTo(act.L, { t: 'aheart' });
  }
  function gotHeart(L) {
    if (!act) return;
    if (!act.host) { if (L === act.L) spawnHeart(); return; }
    const now = Date.now(); if (now - (L._heartAt || 0) < 200) return; L._heartAt = now;
    spawnHeart();
    heartRelay = heartRelay.filter(t => now - t < 1000); if (heartRelay.length >= 8) return; heartRelay.push(now);
    for (const M of members()) if (M !== L) sendTo(M, { t: 'aheart' });
  }
  // The phone that's live: someone came to watch.
  function actWelcome(L) {
    actCall(L);
    actSys(T('{0} joined', nameOf(L)), true);
    sendCount();
    $('#actinvite').hidden = true;
    renderActive();
  }
  function actAdmit(L) {
    if (!act || !act.host || L.gone || L.member) return;
    clearTimeout(L.askTimer);
    if (actWatching() >= ACT_MAX()) { sendTo(L, { t: 'busy', full: 1, act: 1 }); setTimeout(() => dropLink(L), 400); return; }
    L.gated = false; sendTo(L, { t: 'accept' }); joinLink(L); afterJoinHello(L);
  }
  function sendCount() { if (act && act.host) sendAll({ t: 'acount', n: actWatching(), bc: !!act.bc }); }
  function actCall(L) {
    if (!act || !act.host || !peer || !peer.open) return;
    const old = act.calls.get(L.id); if (old) { act.calls.delete(L.id); try { old.close(); } catch (_) {} }
    let call = null;
    try { call = pcFor(L).call(L.id, act.local, { metadata: { cher: 'active' } }); } catch (_) {}
    for (const ms of [400, 1500, 4000]) setTimeout(() => fxRoute(), ms);
    if (!call) return;
    act.calls.set(L.id, call);
    call.on('close', () => { if (act && act.calls.get(L.id) === call) act.calls.delete(L.id); });
    call.on('error', () => {});
  }
  function gotActCall(L, call) {
    if (!act || act.host || act.L !== L) { try { call.close(); } catch (_) {} return; }
    if (act.call && act.call !== call) { const o = act.call; act.call = null; try { o.close(); } catch (_) {} }
    act.call = call;
    call.answer();
    call.on('stream', s => {
      if (!act || act.call !== call) return;
      act.remote = s;
      const v = $('#actvideo'); v.srcObject = s; v.muted = false;
      v.play().then(() => { $('#actsound').hidden = true; }).catch(() => { v.muted = true; v.play().catch(() => {}); $('#actsound').hidden = false; });
      renderActive();
    });
    call.on('close', () => { if (act && act.call === call) { act.call = null; act.remote = null; renderActive(); } });
    call.on('error', () => {});
  }
  function actLeft(L) {
    if (!act || !act.host) return;
    const c = act.calls.get(L.id); if (c) { act.calls.delete(L.id); try { c.close(); } catch (_) {} }
    sendCount(); renderActive();
  }
  // The viewer side: the stream finished (or the phone that was live went away).
  function actEnded(text) {
    if (!act || act.host) return;
    if (act.call) { try { act.call.close(); } catch (_) {} act.call = null; }
    $('#actvideo').srcObject = null;
    $('#actendtext').textContent = text || T('This Showtime stream has ended.');
    $('#actended').hidden = false; $('#actback').focus();
  }
  async function actReplace(track) {
    track = sendable(track);
    for (const call of act.calls.values()) { const s = callSender(call, 'video'); if (s) await s.replaceTrack(track).then(() => tuneSender(s), () => {}); }
  }
  async function actFlip() {
    if (!act || !act.host) return;
    const want = act.facing === 'user' ? 'environment' : 'user';
    const src = act.bc ? act.cam : act.local;
    const r = await openOtherCam(want, act.facing, src);
    if (!r) { note(T("Couldn't switch cameras on this device.")); return; }
    if (r.facing !== want) note(T("Couldn't switch cameras on this device."));
    const s = fxCam(r.s), facing = r.facing;
    if (!act || !act.host) { s.getTracks().forEach(t => t.stop()); return; }
    const cam = s.getVideoTracks()[0];
    if (act.bc) {   // broadcasting: the camera feeds the broadcast picture, which is what viewers get
      act.cam.getVideoTracks().forEach(t => { t.stop(); act.cam.removeTrack(t); });
      act.cam.addTrack(cam); act.facing = facing; return;
    }
    await actReplace(cam);
    act.local.getVideoTracks().forEach(t => { t.stop(); act.local.removeTrack(t); });
    act.local.addTrack(cam); act.facing = facing;
    $('#actvideo').classList.toggle('mirror', facing === 'user');
  }
  function actMic() {
    if (!act || !act.host) return;
    const t = act.local.getAudioTracks()[0]; if (!t) return;
    act.mic = !act.mic; t.enabled = act.mic; renderActive();
  }
  // Called when a session ends, for whatever reason.
  function actStop() {
    const a = act; if (!a) return;
    act = null;
    if (a.host) { for (const c of a.calls.values()) { try { c.close(); } catch (_) {} } a.local.getTracks().forEach(t => t.stop()); if (a.bc) { TelegrfBroadcast.stop(); a.cam.getTracks().forEach(t => t.stop()); document.body.classList.remove('bcasting'); } }
    else if (a.call) { try { a.call.close(); } catch (_) {} }
    const v = $('#actvideo'); v.srcObject = null;
    $('#actview').hidden = true; document.body.classList.remove('acting', 'bcwatch'); $('#fxbar').hidden = true;
    actList.innerHTML = ''; $('#acthearts').innerHTML = '';
    releaseCamera();
  }
  function endActive() {
    if (!act) return;
    if (act.host) { sendAll({ t: 'aend' }); setTimeout(() => disconnectByUser(T('Your Showtime stream ended.')), 120); }
    else disconnectByUser(T('You left the Showtime stream.'));
  }
  $('#goactive').addEventListener('click', goActive);
  $('#gobroadcast').addEventListener('click', e => goActive(e, true));
  $('#actbc').addEventListener('click', () => { if (act && act.bc) act.bc.panel(); });
  $('#actclose').addEventListener('click', endActive);
  $('#actback').addEventListener('click', () => finishSession(T('This Showtime stream has ended.')));
  $('#actform').addEventListener('submit', e => { e.preventDefault(); const b = $('#actbox'); actSend(b.value); b.value = ''; });
  $('#actheart').addEventListener('click', sendHeart);
  $('#actflip').addEventListener('click', actFlip);
  $('#actfx').addEventListener('click', () => toggleFxBar());
  $('#vfx').addEventListener('click', () => toggleFxBar());

  // ---------- camera effects: the picker and the camera ----------
  let fxLoading = false;
  function renderFx(box) {
    if (!FX) return;
    box.textContent = '';
    for (const e of FX.EFFECTS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'fxchip'; b.dataset.fx = e.id; b.setAttribute('role', 'option');
      const sw = document.createElement('span'); sw.className = 'sw';
      if (e.emoji) sw.textContent = e.emoji;
      else if (e.id === 'none') sw.textContent = '⊘';
      else sw.style.background = e.sw;
      const lab = document.createElement('span'); lab.textContent = T(e.name);
      b.append(sw, lab); b.addEventListener('click', () => { if (FX.current === e.id && e.opts) pickOpt(e.id, FX.opt(e.id) + 1); else pickFx(e.id); });
      box.appendChild(b);
    }
    // A row of options (colors, sizes) under the strip, for the effect that's on.
    let ob = box.nextElementSibling;
    if (!ob || !ob.classList.contains('fxopts')) { ob = document.createElement('div'); ob.className = 'fxopts'; ob.setAttribute('role', 'radiogroup'); box.after(ob); }
    syncFx();
  }
  function renderOpts() {
    const e = FX.EFFECTS.find(x => x.id === FX.current);
    document.querySelectorAll('.fxopts').forEach(ob => {
      ob.textContent = ''; ob.hidden = !(e && e.opts);
      if (ob.hidden) return;
      ob.setAttribute('aria-label', T(e.name));
      e.opts.forEach((name, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'fxopt'; b.textContent = T(name);
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', FX.opt(e.id) === i ? 'true' : 'false');
        b.addEventListener('click', () => pickOpt(e.id, i)); ob.append(b);
      });
    });
  }
  // "Your photo" as a background: pick one from this device. It stays on this device; only the finished video is sent.
  const bgPick = document.createElement('input'); bgPick.type = 'file'; bgPick.accept = 'image/*'; bgPick.hidden = true; document.body.append(bgPick);
  bgPick.addEventListener('change', async () => {
    const f = bgPick.files && bgPick.files[0]; bgPick.value = ''; if (!f) return;
    try { const bmp = await createImageBitmap(f); FX.setBgPhoto(bmp); pickOpt('bg', 6, true); } catch (_) { note(T("Couldn't open that photo. Try another one."), 'warn'); }
  });
  function pickOpt(id, i, ready) {
    if (id === 'bg' && i === 6 && !ready) { bgPick.click(); return; }
    const n = FX.setOpt(id, i);
    let all = {}; try { all = JSON.parse(store.get('cher-fxo') || '{}') || {}; } catch (_) {}
    all[id] = n; store.set('cher-fxo', JSON.stringify(all)); renderOpts();
  }
  function syncFx() {
    if (!FX) return;
    document.querySelectorAll('.fxchip').forEach(b => {
      const on = b.dataset.fx === FX.current;
      b.setAttribute('aria-selected', on ? 'true' : 'false'); b.classList.toggle('loading', on && fxLoading);
    });
    const on = FX.current !== 'none';
    for (const id of ['#vfx', '#actfx']) $(id).classList.toggle('fxon', on);
    // Effects with writing show unmirrored on your own screen, so the words read the right way round.
    document.body.classList.toggle('fxtext', FX.current === 'telegram');
    renderOpts();
  }
  function fxNote(text) { $('#fxnote').textContent = text || ''; if (!$('#camsheet').hidden) { $('#camhint').textContent = text || T('Tap for photo, hold for video'); } }
  // When the camera turns off, the effect turns off too, so it isn't still on next time.
  function fxOff() { if (FX && FX.current !== 'none') { FX.set('none'); store.set('cher-fx', 'none'); syncFx(); } }
  function pickFx(id) {
    if (!FX) return;
    FX.set(id); store.set('cher-fx', FX.current); syncFx();
    if (!fxLoading) fxNote('');
  }
  function toggleFxBar(force) {
    if (!FX) return;
    const bar = $('#fxbar'), open = force != null ? force : bar.hidden;
    if (open) { renderFx($('#fxchips')); fxNote(''); }
    bar.hidden = !open;
    if (open) { const sel = bar.querySelector('.fxchip[aria-selected="true"]'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  }
  if (FX) {
    FX.caption = () => myName.trim();
    FX.on((type, v) => {
      if (type === 'change') fxRoute();
      if (type === 'loading') { fxLoading = !!v; syncFx(); fxNote(v ? T(FX.isBg && FX.isBg(FX.current) ? 'Loading background…' : FX.isHair(FX.current) ? 'Loading hair effects…' : 'Loading face effects…') : ''); }
      else if (type === 'error') { fxLoading = false; FX.set('none'); store.set('cher-fx', 'none'); syncFx(); fxNote(T("Face effects couldn't load. Check your internet connection and try again.")); }
      else if (type === 'slow') { store.set('cher-fx', 'none'); syncFx(); fxNote(T('Face effects were turned off because this device is running slowly.')); note(T('Face effects were turned off because this device is running slowly.')); }
    });
    try { const o = JSON.parse(store.get('cher-fxo') || '{}') || {}; for (const k in o) FX.setOpt(k, k === 'bg' && +o[k] === 6 ? 0 : +o[k] || 0); } catch (_) {}
    // Each time the camera starts it starts plain; the effect's last option (color, size) is remembered.
    store.set('cher-fx', 'none');
  }
  $('#fxclose').addEventListener('click', () => toggleFxBar(false));

  // The camera: tap for a photo, hold for a video, with effects. What you take goes into the chat.
  let cam = null;   // { stream, facing, rec, chunks, blob, kind, url, timer }
  const camTrack = () => cam && cam.stream && cam.stream.getVideoTracks()[0];
  async function camGet(facing) {
    try { return fxCam(await navigator.mediaDevices.getUserMedia({ video: camConstraints(facing), audio: AUDIO_C })); }
    catch (e) {
      if (e && e.name === 'NotAllowedError') { try { return fxCam(await navigator.mediaDevices.getUserMedia({ video: camConstraints(facing) })); } catch (e2) { mediaError(e2, true); return null; } }
      mediaError(e, true); return null;
    }
  }
  async function openCamera() {
    if (!CAM_OK || cam) return;
    if (vid || act) { note(T('Turn off video to use the camera.')); return; }
    const s = await camGet('user'); if (!s) return;
    cam = { stream: s, facing: 'user' };
    const v = $('#camview'); v.srcObject = s; v.classList.add('mirror'); v.play().catch(() => {});
    renderFx($('#camfx')); camLive(true);
    $('#camsheet').hidden = false; document.body.classList.add('camming');
    const sel = $('#camfx').querySelector('.fxchip[aria-selected="true"]'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  function camLive(live) {
    $('#camview').hidden = !live; $('#camlive').hidden = !live; $('#camafter').hidden = live; $('#camflip').hidden = !live;
    if (live) {
      $('#camshot').hidden = true; $('#camclip').hidden = true; $('#camclip').pause();
      if (cam && cam.url) { URL.revokeObjectURL(cam.url); cam.url = null; }
      if (cam) { cam.blob = null; cam.kind = null; }
      $('#camhint').textContent = fxLoading ? T('Loading face effects…') : T('Tap for photo, hold for video');
    }
  }
  function closeCamera() {
    if (!vid || !vid.cam) fxOff();
    const c = cam; if (!c) return;
    cam = null;
    if (c.rec && c.rec.state !== 'inactive') { c.discard = true; try { c.rec.stop(); } catch (_) {} }
    clearInterval(c.timer);
    c.stream.getTracks().forEach(t => t.stop());
    if (c.url) URL.revokeObjectURL(c.url);
    $('#camview').srcObject = null; $('#camclip').removeAttribute('src'); $('#camclip').load();
    $('#camsheet').hidden = true; $('#camrec').hidden = true; $('#shutter').classList.remove('rec');
    document.body.classList.remove('camming');
    releaseCamera();
  }
  async function camPhoto() {
    if (!cam) return;
    // The effects picture, or (if that's slow to come) a plain copy of what the camera shows.
    let blob = await Promise.race([FX.snapshot(camTrack()), new Promise(r => setTimeout(() => r(null), 1500))]);
    if (!blob) {
      const v = $('#camview'), c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0); blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    }
    if (!blob || !cam) return;
    cam.blob = blob; cam.kind = 'photo'; cam.url = URL.createObjectURL(blob);
    const img = $('#camshot'); img.src = cam.url; img.hidden = false;
    camLive(false); $('#camshot').hidden = false;
  }
  function recType() {
    for (const t of ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
      if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) return t;
    return '';
  }
  function camRecStart() {
    if (!cam || cam.rec || !window.MediaRecorder) return false;
    const type = recType();
    let rec; try { rec = new MediaRecorder(cam.stream, type ? { mimeType: type, videoBitsPerSecond: 2500000 } : undefined); } catch (_) { return false; }
    const c = cam; c.rec = rec; c.chunks = []; c.started = Date.now(); c.discard = false;
    rec.ondataavailable = e => { if (e.data && e.data.size) c.chunks.push(e.data); };
    rec.onstop = () => {
      clearInterval(c.timer); $('#camrec').hidden = true; $('#shutter').classList.remove('rec');
      const chunks = c.chunks; c.rec = null;
      if (c.discard || cam !== c || !chunks.length) return;
      const blob = new Blob(chunks, { type: (rec.mimeType || type || 'video/webm').split(';')[0] });
      c.blob = blob; c.kind = 'video'; c.url = URL.createObjectURL(blob);
      const v = $('#camclip'); v.src = c.url; v.hidden = false; v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      camLive(false); $('#camclip').hidden = false;
    };
    rec.start(500);
    $('#shutter').classList.add('rec'); $('#camrec').hidden = false; $('#camrec').textContent = '0:00';
    c.timer = setInterval(() => {
      const sec = Math.floor((Date.now() - c.started) / 1000);
      $('#camrec').textContent = '0:' + String(sec).padStart(2, '0');
      if (sec >= 30) camRecStop();
    }, 250);
    return true;
  }
  function camRecStop() { if (cam && cam.rec && cam.rec.state !== 'inactive') { try { cam.rec.stop(); } catch (_) {} } }
  async function camSend() {
    const c = cam; if (!c || !c.blob) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
    if (c.kind === 'photo') {
      const f = new File([c.blob], 'Telegrf-photo-' + stamp + '.jpg', { type: 'image/jpeg' });
      const p = flags.photos ? await chatPhoto(f) : null;
      if (p) enqueue([p]); else if (flags.files) enqueue([fromFile(f)]); else { note(T("Photos can't be sent right now.")); return; }
    } else {
      if (!flags.files) { note(T("Videos can't be sent right now.")); return; }
      const ext = /mp4/.test(c.blob.type) ? 'mp4' : 'webm';
      enqueue([fromFile(new File([c.blob], 'Telegrf-video-' + stamp + '.' + ext, { type: c.blob.type || 'video/' + ext }))]);
    }
    closeCamera();
  }
  async function camFlip() {
    if (!cam || cam.rec) return;
    const want = cam.facing === 'user' ? 'environment' : 'user';
    const r = await openOtherCam(want, cam.facing, cam.stream, { audio: AUDIO_C });
    if (!r) { note(T("Couldn't switch cameras on this device.")); return; }
    if (r.facing !== want) note(T("Couldn't switch cameras on this device."));
    const s = fxCam(r.s), facing = r.facing;
    if (!cam) { s.getTracks().forEach(t => t.stop()); return; }
    cam.stream.getTracks().forEach(t => t.stop());
    cam.stream = s; cam.facing = facing;
    const v = $('#camview'); v.srcObject = s; v.classList.toggle('mirror', facing === 'user'); v.play().catch(() => {});
  }
  {
    const sh = $('#shutter'); let holdT = null, held = false, downAt = 0;
    sh.addEventListener('pointerdown', e => {
      if (!cam || cam.blob) return;
      e.preventDefault(); held = false; downAt = performance.now();
      try { sh.setPointerCapture(e.pointerId); } catch (_) {}
      holdT = setTimeout(() => { held = camRecStart(); }, 350);
    });
    const up = () => {
      if (holdT == null) return;
      clearTimeout(holdT); holdT = null;
      // A quick tap is always a photo, even if a busy phone started recording a moment too soon.
      if (held && performance.now() - downAt < 350 && cam && cam.rec) { cam.discard = true; try { cam.rec.stop(); } catch (_) {} held = false; }
      if (held) camRecStop(); else camPhoto();
      held = false;
    };
    sh.addEventListener('pointerup', up); sh.addEventListener('pointercancel', up);
    sh.addEventListener('contextmenu', e => e.preventDefault());
    sh.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); camPhoto(); } });
  }
  $('#cambtn').addEventListener('click', openCamera);
  // Light or dark: Automatic follows the phone. The phone's status and navigation bars match the screen.
  { const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
    const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
    const theme = () => { const t = store.get('cher-theme'); return t === 'light' || t === 'dark' ? t : 'auto'; };
    // On a computer with a dark design around the app (Glow or Bold), Automatic means dark, so the middle matches the sides.
    const deskDark = () => { const d = document.documentElement.dataset.desk; return !!d && d !== 'light' && matchMedia('(min-width:1180px)').matches; };
    const isLight = () => theme() === 'light' || (theme() === 'auto' && !deskDark() && !!(mq && mq.matches));
    const syncBars = () => {
      const lt = isLight(), live = document.body.classList.contains('live');
      document.documentElement.classList.toggle('lt', lt);
      const t = theme(); if (t === 'auto' && deskDark()) document.documentElement.dataset.theme = 'dark'; else if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
      const col = live ? (lt ? '#fff4ec' : '#0B0E13') : (lt ? '#EEF2F7' : '#0B0E13');
      for (const m of metas) { m.content = col; m.removeAttribute('media'); }
      if (NATIVE) nat('setBars', { light: lt, color: col }).catch(() => {});
    };
    new MutationObserver(syncBars).observe(document.body, { attributes: true, attributeFilter: ['class'] }); syncBars();
    if (mq && mq.addEventListener) mq.addEventListener('change', syncBars);
    const sel = $('#pref-theme'); sel.value = theme();
    // App lock (lock.js does the work; these are its switches)
    const LK = window.TelegrfLock;
    const renderLock = async () => {
      const on = !!(LK && LK.on);
      $('#pref-lock').checked = on; $('#pref-lock').disabled = !LK || !window.crypto || !crypto.subtle; $('#lockrows').hidden = !on;
      if (!on) return;
      $('#pref-lockafter').value = String(LK.after);
      const bioOk = await LK.bioAvailable();
      $('#lockbiorow').hidden = !bioOk; $('#pref-lockbio').checked = LK.bio;
    };
    if (LK) {
      renderLock();
      $('#pref-lock').addEventListener('change', async e => {
        const want = e.target.checked; e.target.checked = !want;
        const ok = want ? await LK.enable() : await LK.change('off');
        if (ok && want) note(T('App lock is on. You will need your code to open Telegrf.'));
        if (ok && !want) note(T('App lock is off.'));
        renderLock();
      });
      $('#pref-lockafter').addEventListener('change', e => LK.setAfter(+e.target.value));
      $('#pref-lockbio').addEventListener('change', async e => {
        const want = e.target.checked; e.target.checked = !want;
        const r = await LK.setBio(want);
        if (r === 'unsupported') note(T("This phone can't unlock Telegrf with Face ID or fingerprint yet. Use your code."), 'warn');
        renderLock();
      });
      $('#lockchange').addEventListener('click', async () => { if (await LK.change('code')) note(T('Your lock code was changed.')); });
    }
    sel.addEventListener('change', () => { store.set('cher-theme', sel.value); syncBars(); });
  }
  // Group squares: tell the layout how tall they are so the chat starts underneath.
  if (window.ResizeObserver) { const tl = $('#tiles'), ss = $('#session'); new ResizeObserver(() => ss.style.setProperty('--tilesh', tl.offsetHeight + 'px')).observe(tl); }
  // The camera and voice-note buttons live in the column of round buttons on the right of a call.
  { const rail = $('#livecol');
    for (const id of ['#voicestart', '#vidstart', '#addbtn']) { const b = $(id); if (b && rail) { b.classList.remove('icon-btn', 'gear', 'addbtn'); b.classList.add('railbtn'); rail.prepend(b); } }
    // the camera joins the bottom panel, next to the voice-note button
    const cam = $('#cambtn'), comp = $('#composer'); if (cam && comp) { cam.classList.remove('railbtn'); comp.insertBefore(cam, $('#mic')); }
    // labels under the round buttons
    for (const [id, word] of [['#addbtn', 'Add'], ['#vidstart', 'Video'], ['#voicestart', 'Voice call'], ['#chirp', 'Beep'], ['#ptt', 'Walkie'], ['#livfiles', 'More'], ['#livleave', 'Leave']]) { const b = $(id); if (b) b.dataset.label = T(word); }
    // a modern three-line menu icon for Settings
    const sb = $('#settingsbtn svg'); if (sb) sb.innerHTML = '<path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'; }
  // Their photo card shrinks to a small picture while typing or once the conversation gets long.
  { let full = false;   // once the messages fill the space under the card, it stays small for the rest of the chat
    const syncCard = () => {
      const m = $('#msgs');
      const real = m.querySelectorAll('.msg').length;
      if (!real) full = false;
      else full = true;   // as soon as the conversation starts, the photo and buttons make room for it
      if (!real) manual = null;
      const typing = document.body.classList.contains('kbmode');
      const small = typing || (manual ? manual === 'small' : full);
      document.body.classList.toggle('cardsmall', small);
      document.body.classList.toggle('cardbig', !!real && !small);
      // a new message while the big photo is showing: a small pill to jump back to the chat
      if (small || !real) { seen = real; newPill.hidden = true; }
      else if (real > seen) newPill.hidden = false;
    };
    let seen = 0;
    const newPill = document.createElement('button');
    newPill.type = 'button'; newPill.className = 'cardnew'; newPill.hidden = true; newPill.textContent = T('New message');
    newPill.addEventListener('click', () => { manual = 'small'; syncCard(); });
    $('#session').appendChild(newPill);
    // Tap their photo to switch between the big picture and the chat view, any time.
    let manual = null;
    const flip = e => {
      if (!document.body.classList.contains('live') || $('#stage').classList.contains('invideo')) return;
      e.preventDefault();
      const small = document.body.classList.contains('cardsmall');
      if (document.body.classList.contains('kbmode')) { manual = 'big'; try { box.blur(); } catch (_) {} }
      else manual = small ? 'big' : 'small';
      syncCard();
    };
    for (const id of ['#theirphoto', '#theirinitials']) { const el = $(id); if (el) { el.addEventListener('click', flip); el.style.cursor = 'pointer'; el.title = T('Tap to switch between the photo and the chat'); } }
    new MutationObserver(syncCard).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(syncCard).observe($('#msgs'), { childList: true }); syncCard(); }
  // Terms and Privacy: in the Android app, open them in the phone's browser.
  document.querySelectorAll('a.legallink').forEach(a => a.addEventListener('click', e => {
    if (!NATIVE) return;
    e.preventDefault();
    try { window.open(a.href, '_system'); } catch (_) {}
    setTimeout(() => { if (document.visibilityState === 'visible') location.href = a.href; }, 400);
  }));
  $('#camclose').addEventListener('click', closeCamera);
  $('#camflip').addEventListener('click', camFlip);
  $('#camretake').addEventListener('click', () => camLive(true));
  $('#camsend').addEventListener('click', camSend);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && cam) closeCamera(); });
  $('#actmic').addEventListener('click', actMic);
  $('#actcount').addEventListener('click', () => { if (act && act.host) $('#actinvite').hidden = !$('#actinvite').hidden; });
  $('#actinvclose').addEventListener('click', () => { $('#actinvite').hidden = true; });
  $('#actcodechip').addEventListener('click', () => { if (act && act.host) $('#actinvite').hidden = !$('#actinvite').hidden; });
  $('#actask').addEventListener('change', e => { if (!act || !act.host) return; act.ask = e.target.checked; store.set('cher-actask', act.ask ? '1' : '0'); });
  $('#actsound').addEventListener('click', () => { const v = $('#actvideo'); v.muted = false; v.play().then(() => { $('#actsound').hidden = true; }).catch(() => {}); });
  $('#actshare').addEventListener('click', async () => {
    const link = shareLink(); if (!link) return;
    const b = $('#actshare');
    try { if (navigator.share) { await navigator.share({ title: T('Watch me on Telegrf'), url: link }); return; } } catch (_) { return; }
    try { await navigator.clipboard.writeText(link); b.textContent = T('Link copied'); } catch (_) { b.textContent = link; }
    setTimeout(() => { b.textContent = T('Share link'); }, 2500);
  });
  $('#actbox').addEventListener('focus', () => { setTimeout(kbCheck, 60); setTimeout(kbCheck, 400); });
  $('#actbox').addEventListener('blur', () => setTimeout(kbCheck, 80));
  function renderActCard() {
    $('#actcard').hidden = !actOk();
    const h = $('#actcard .hint'); if (h) h.textContent = T('Go live with your camera. Anyone with your code or link can watch and chat, up to {0} people.', ACT_MAX());
  }
  window.__cherActive = () => act && { host: act.host, viewers: act.host ? members().length : act.count, calls: act.host ? act.calls.size : (act.call ? 1 : 0),
    remoteLive: !!(act.remote && act.remote.getVideoTracks()[0] && act.remote.getVideoTracks()[0].readyState === 'live'),
    lines: [...actList.children].map(li => li.textContent).slice(-8), hearts: $('#acthearts').childElementCount, ended: !$('#actended').hidden };

  // ---------- your permanent number, contacts and ringing ----------
  // Every phone gets an 8-digit number that never changes, held by a key that stays on the phone. While Telegrf is
  // open it listens on that number too, so people can call it directly. When it's closed, the website can ring it
  // with a notification (if the person turned that on). Contacts are kept only on this phone.
  const NUM_RE = /^[1-9]\d{7}$/;
  const NUM_OK = () => flags.numbers !== false && !!CTRL;
  const fmtNum = n => n ? n.slice(0, 4) + ' ' + n.slice(4) : '';
  let myNum = NUM_RE.test(store.get('cher-num') || '') ? store.get('cher-num') : '';
  contacts = (() => { try { const a = JSON.parse(store.get('cher-contacts') || '[]'); return Array.isArray(a) ? a.filter(c => c && NUM_RE.test(c.n)).slice(0, 500) : []; } catch (_) { return []; } })();
  const blockedNums = new Set((() => { try { return JSON.parse(store.get('cher-blocknums') || '[]'); } catch (_) { return []; } })());
  const ringPolicy = () => store.get('cher-ringwho') === 'contacts' ? 'contacts' : 'anyone';
  const te8 = new TextEncoder();
  const b64uBytes = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let numKeyP = null;
  function numKey() {
    if (numKeyP) return numKeyP;
    numKeyP = (async () => {
      let jwk = null; try { jwk = JSON.parse(store.get('cher-numkey') || 'null'); } catch (_) {}
      if (!jwk || !jwk.d) {
        const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
        jwk = await crypto.subtle.exportKey('jwk', kp.privateKey); store.set('cher-numkey', JSON.stringify(jwk));
      }
      const priv = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      return { priv, pub: { x: jwk.x, y: jwk.y } };
    })();
    return numKeyP;
  }
  async function numSign(msg) { const k = await numKey(); return b64uBytes(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.priv, te8.encode(msg))); }
  async function claimNumber() {
    if (myNum || !NUM_OK() || claimNumber.busy) return;
    claimNumber.busy = true;
    try {
      const k = await numKey();
      const r = await ctrlFetch('/api/number/claim', { dk: DEVICE_KEY, pub: k.pub });
      if (r.ok && NUM_RE.test(r.j.num || '')) { myNum = r.j.num; store.set('cher-num', myNum); renderNumber(); startInbox(); }
    } catch (_) {}
    claimNumber.busy = false;
  }
  // Listening on our number while the app is open: links that arrive there are handled like any other.
  function startInbox() {
    if (!myNum || inbox || typeof Peer === 'undefined' || !NUM_OK() || !peer) return;
    clearTimeout(startInbox.t);
    const p = new Peer(PREFIX + 'n' + myNum, Object.assign({ debug: 0, config: { iceServers } }, CFG.PEER_SERVER || {}));
    inbox = p;
    p.on('connection', c => { if (peer && !peer.destroyed) peer.emit('connection', c); else try { c.close(); } catch (_) {} });
    p.on('call', call => { if (peer && !peer.destroyed) peer.emit('call', call); else try { call.close(); } catch (_) {} });
    p.on('error', e => {
      if (inbox !== p) return;
      // Another tab (or something else) already has our number: try again in a while.
      if (e.type === 'unavailable-id' || e.type === 'invalid-id') { try { p.destroy(); } catch (_) {} inbox = null; startInbox.t = setTimeout(startInbox, 20000); return; }
      if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(e.type)) inboxRetry(p);
    });
    p.on('disconnected', () => inboxRetry(p));
  }
  function inboxRetry(p) {
    if (inbox !== p) return;
    clearTimeout(startInbox.r);
    startInbox.r = setTimeout(() => {
      if (inbox !== p) return;
      if (p.destroyed) { inbox = null; startInbox(); return; }
      if (p.disconnected) { try { p.reconnect(); } catch (_) { try { p.destroy(); } catch (__) {} inbox = null; startInbox(); } }
    }, 4000);
  }
  // Proving numbers on each link: we sign our number with this link's two ids; they check it with our public key.
  const numPubs = new Map();
  function numPub(n) {
    if (numPubs.has(n)) return numPubs.get(n);
    const p = (async () => {
      try {
        const r = await ctrlFetch('/api/number/' + n); if (!r.ok || !r.j.pub) return null;
        return await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: r.j.pub.x, y: r.j.pub.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      } catch (_) { return null; }
    })();
    numPubs.set(n, p); p.then(k => { if (!k) numPubs.delete(n); });
    return p;
  }
  async function sendNumId(L) {
    if (!myNum || !L.conn || !NUM_OK()) return;
    const c = L.conn;
    let sig = ''; try { sig = await numSign('num|' + myNum + '|' + myIdFor(L) + '|' + L.id); } catch (_) {}
    if (sig && L.conn === c) sendTo(L, { t: 'numid', num: myNum, sig });
  }
  async function gotNumId(L, m) {
    const n = String(m.num || '');
    if (!NUM_RE.test(n) || typeof m.sig !== 'string' || m.sig.length > 200) return;
    const key = await numPub(n); if (!key) return;
    let ok = false;
    try { ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(m.sig), te8.encode('num|' + n + '|' + L.id + '|' + myIdFor(L))); } catch (_) {}
    if (!ok || L.gone) return;
    L.num = n; L.numOk = true; seenName(L); showCtNote(L);
    if (L.callNum && n !== L.callNum) { notReallyThem(L); return; }
    if (L.callNum && L.acceptPending && L.awaitAccept && !L.member) { L.acceptPending = false; L.awaitAccept = false; clearTimeout(L.acceptTimer); clearTimeout(L.idTimer); joinLink(L); afterJoinHello(L); }
    if (L._numWait) { const w = L._numWait; L._numWait = null; w(); }
    if (asking === L) renderAsk(L);
    if (L.member) { showPeer(); if (personL === L) renderPersonNum(L); }
  }
  const waitNum = (L, ms) => new Promise(res => { if (L.numOk) return res(); L._numWait = res; setTimeout(() => { if (L._numWait === res) { L._numWait = null; res(); } }, ms); });
  const pairPrint = async (callee, caller) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', te8.encode('cher|' + callee + '|' + caller)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
  // Tell the website where to ring us, who may, and who's blocked (as one-way fingerprints, not numbers).
  let syncTimer = null, syncSub;
  function syncNumber(what) {
    if (what && 'sub' in what) syncSub = what;
    clearTimeout(syncTimer);
    return new Promise(res => { syncTimer = setTimeout(() => doSync().then(res), what && 'sub' in what ? 0 : 1500); });
  }
  async function doSync() {
    if (!myNum || !NUM_OK()) return null;
    const fields = { sub: syncSub ? syncSub.sub : undefined, policy: ringPolicy(),
      allow: await Promise.all(contacts.map(c => pairPrint(myNum, c.n))),
      block: await Promise.all([...blockedNums].map(n => pairPrint(myNum, n))),
      blockDk: [...blocked].filter(x => /^[0-9a-f]{32}$/.test(x)).slice(-500) };
    syncSub = undefined;
    const ts = Date.now();
    try {
      const r = await ctrlFetch('/api/number/update', { num: myNum, ts, dk: DEVICE_KEY, ...fields, sig: await numSign('update|' + myNum + '|' + ts + '|' + JSON.stringify(fields)) });
      if (r.status === 404 && r.j.error === 'none') { myNum = ''; store.set('cher-num', ''); claimNumber(); }
      return r;
    } catch (_) { return null; }
  }

  // ----- contacts -----
  const contactOf = n => n ? contacts.find(c => c.n === n) || null : null;
  function saveContacts() { store.set('cher-contacts', JSON.stringify(contacts.slice(0, 500))); renderContacts(); try { renderStart(); } catch (_) {} syncNumber(); if (window.__cherSafety) { renderSafety(); bkSoon(); if (contacts.length === 1) keepStorage(); } }
  function addContact(n, name, photo) {
    if (!NUM_RE.test(n) || n === myNum) return;
    const c = contactOf(n);
    if (c) { if (name) { c.name = name.slice(0, 40); if (c.now && c.now.toLocaleLowerCase() === c.name.trim().toLocaleLowerCase()) delete c.now; } if (photo) c.photo = photo; }
    else contacts.unshift({ n, name: (name || '').slice(0, 40), photo: photo || '', at: Date.now() });
    saveContacts();
  }
  // A saved contact keeps the name you gave them. If they now use a different screen name,
  // remember it so the address book can show a small "now goes by …" note.
  function seenName(L) {
    if (!L || !L.numOk || !L.user) return;
    const c = contactOf(L.num); if (!c) return;
    const same = !c.name || c.name.trim().toLocaleLowerCase() === L.user.toLocaleLowerCase();
    const now = same ? '' : L.user.slice(0, 30);
    if ((c.now || '') !== now) { if (now) c.now = now; else delete c.now; saveContacts(); }
  }
  function removeContact(n) { contacts = contacts.filter(c => c.n !== n); saveContacts(); }
  const contactLabel = c => (c && c.name) || fmtNum(c && c.n);
  function contactAvatar(el, c) {
    el.textContent = '';
    if (c && c.photo) { const im = document.createElement('img'); im.src = c.photo; im.alt = ''; el.append(im); }
    else el.textContent = initialsOf(c && c.name) || '#';
  }
  function renderNumber() {
    const on = NUM_OK() && !!myNum;
    $('#numrow').hidden = !on; if (on) $('#mynum').textContent = fmtNum(myNum);
    $('#contactscard').hidden = !NUM_OK();
    $('#bookbtn').hidden = !NUM_OK();
    $('#ringrows').hidden = !NUM_OK();
    renderRingSetting();
    if (window.__cherSafety) renderSafety();
  }
  function renderContacts() {
    const ul = $('#contactlist'); ul.innerHTML = '';
    for (const c of contacts) {
      const li = document.createElement('li'); li.className = 'contact';
      const av = document.createElement('span'); av.className = 'cav'; av.setAttribute('aria-hidden', 'true'); contactAvatar(av, c);
      const who = document.createElement('button'); who.type = 'button'; who.className = 'cwho';
      const nm = document.createElement('strong'); nm.textContent = contactLabel(c);
      const nb = document.createElement('small'); nb.textContent = fmtNum(c.n);
      { const tg = tagChip(c); if (tg) nm.append(' ', tg); }
      who.append(nm, nb); who.addEventListener('click', () => openContact(c));
      const call = document.createElement('button'); call.type = 'button'; call.className = 'ccall'; call.setAttribute('aria-label', T('Call {0}', contactLabel(c)));
      call.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6.6 3.5h3l1.4 4.2-2 1.6a12 12 0 0 0 5.7 5.7l1.6-2 4.2 1.4v3A2.1 2.1 0 0 1 18.4 19.6 15.6 15.6 0 0 1 4.4 5.6 2.1 2.1 0 0 1 6.6 3.5Z" fill="currentColor"/></svg>';
      call.addEventListener('click', () => callNumber(c.n));
      li.append(av, who, call); ul.append(li);
    }
    $('#nocontacts').hidden = contacts.length > 0;
    // The home page shows one line that opens the address book, instead of the whole list.
    $('#openbook').hidden = !contacts.length;
    $('#openbooktext').textContent = T('All contacts') + ' (' + contacts.length + ')';
    if (!$('#book').hidden) renderBook();
  }
  // ----- the address book: everyone A to Z, with letter headers, search and a letter strip -----
  const sortKey = c => contactLabel(c).trim();
  function bookLetter(c) {
    const ch = (c.name || '').trim().charAt(0).toLocaleUpperCase();
    return /\p{L}/u.test(ch) ? ch.normalize('NFD').charAt(0) : '#';
  }
  function bookRow(c) {
    const li = document.createElement('li'); li.className = 'contact';
    const av = document.createElement('span'); av.className = 'cav'; av.setAttribute('aria-hidden', 'true'); contactAvatar(av, c);
    const who = document.createElement('button'); who.type = 'button'; who.className = 'cwho';
    const nm = document.createElement('strong'); nm.textContent = contactLabel(c);
    const nb = document.createElement('small'); nb.textContent = fmtNum(c.n);
    if (c.now) { const nw = document.createElement('span'); nw.className = 'cnow'; nw.textContent = ' · ' + T('now goes by {0}', c.now); nb.append(nw); }
    { const tg = tagChip(c); if (tg) nm.append(' ', tg); }
    who.append(nm, nb); who.addEventListener('click', () => openContact(c));
    const call = document.createElement('button'); call.type = 'button'; call.className = 'ccall'; call.setAttribute('aria-label', T('Call {0}', contactLabel(c)));
    call.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6.6 3.5h3l1.4 4.2-2 1.6a12 12 0 0 0 5.7 5.7l1.6-2 4.2 1.4v3A2.1 2.1 0 0 1 18.4 19.6 15.6 15.6 0 0 1 4.4 5.6 2.1 2.1 0 0 1 6.6 3.5Z" fill="currentColor"/></svg>';
    call.addEventListener('click', () => { closeBook(); callNumber(c.n); });
    li.append(av, who, call); return li;
  }
  function renderBook() {
    const q = $('#booksearch').value.trim().toLocaleLowerCase(), qd = digits(q);
    renderBookTags();
    const list = contacts.filter(c => (!bookTag || c.tag === bookTag) && (!q || contactLabel(c).toLocaleLowerCase().includes(q) || (c.now || '').toLocaleLowerCase().includes(q) || (c.note || '').toLocaleLowerCase().includes(q) || (qd && c.n.includes(qd))))
      .sort((a, b) => { const la = bookLetter(a), lb = bookLetter(b); if ((la === '#') !== (lb === '#')) return la === '#' ? 1 : -1; return sortKey(a).localeCompare(sortKey(b), undefined, { sensitivity: 'base', numeric: true }); });
    const ol = $('#booklist'), idx = $('#bookidx'); ol.innerHTML = ''; idx.innerHTML = '';
    let last = null;
    for (const c of list) {
      const L = bookLetter(c);
      if (L !== last) {
        last = L;
        const h = document.createElement('li'); h.className = 'bookhdr'; h.id = 'bk-' + (L === '#' ? 'num' : L); h.textContent = L; ol.append(h);
        const j = document.createElement('button'); j.type = 'button'; j.textContent = L; j.setAttribute('aria-label', T('Jump to {0}', L));
        j.addEventListener('click', () => h.scrollIntoView({ block: 'start' })); idx.append(j);
      }
      ol.append(bookRow(c));
    }
    idx.hidden = q !== '' || !!bookTag || list.length < 8;
    $('#bookempty').hidden = contacts.length > 0;
    if (contacts.length && !list.length) { const li = document.createElement('li'); li.className = 'booknone'; li.textContent = T('No contacts match "{0}".', q); ol.append(li); }
  }
  function openBook() { $('#booksearch').value = ''; renderBook(); $('#book').hidden = false; document.body.classList.add('booking'); $('#bookclose').focus(); }
  function closeBook() { $('#book').hidden = true; document.body.classList.remove('booking'); }
  $('#bookbtn').addEventListener('click', openBook);
  $('#openbook').addEventListener('click', openBook);
  $('#bookclose').addEventListener('click', closeBook);
  $('#bookadd').addEventListener('click', () => openContact(null));
  $('#booksearch').addEventListener('input', renderBook);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#book').hidden && $('#contactsheet').hidden) closeBook(); });
  // The sheet for one contact (or a new one).
  let editing = null, ctPhoto = '';
  function ctPhotoShow() { const i = $('#ctphoto'); i.hidden = !ctPhoto; if (ctPhoto) i.src = ctPhoto; else i.removeAttribute('src'); $('#ctpick').classList.toggle('has', !!ctPhoto); }
  function openContact(c) {
    editing = c ? c.n : ''; ctPhoto = c && c.photo || ''; ctPhotoShow(); $('#cthint').hidden = true; $('#ctsave').textContent = T('Save');
    $('#ct-h').textContent = c ? contactLabel(c) : T('Add contact');
    $('#ctname').value = c ? c.name || '' : '';
    $('#ctnow').hidden = !(c && c.now); if (c && c.now) $('#ctnow').textContent = T('Now goes by {0}', c.now) + ' · ' + T('Use this name');
    $('#ctnum').value = c ? fmtNum(c.n) : ''; $('#ctnum').disabled = !!c;
    $('#ctcall').hidden = !c; $('#ctremove').hidden = !c; $('#ctsched').hidden = !c;
    $('#cttag').value = c && CT_TAGS[c.tag] ? c.tag : ''; $('#ctnote').value = c && c.note || '';
    $('#contactsheet').hidden = false; (c ? $('#ctname') : $('#ctnum')).focus();
  }

  // ---------- rooms: a standing hangout for a group of friends ----------
  // A room is a secret link and a name, kept only on the phones of the people who have it. Whoever opens it first
  // holds its "doorbell" on the same phone book every call already uses (under a scrambled name, not the link);
  // friends who open it later ring the doorbell, prove they know the link, and join automatically. When the holder
  // leaves, someone still inside takes over the doorbell. Nothing about a room is stored on any server.
  const ROOM_RE = /^[a-z2-7]{16}$/, MAX_ROOMS = 30;
  let rooms = (() => { try { const a = JSON.parse(localStorage.getItem('cher-rooms') || '[]'); return Array.isArray(a) ? a.filter(r => r && ROOM_RE.test(r.id)).slice(0, MAX_ROOMS) : []; } catch (_) { return []; } })();
  let curRoom = null, roomPeer = null, roomBusy = false;
  const saveRooms = () => { try { localStorage.setItem('cher-rooms', JSON.stringify(rooms.slice(0, MAX_ROOMS))); } catch (_) {} renderRooms(); };
  const newRoomId = () => { const A = 'abcdefghijklmnopqrstuvwxyz234567', b = crypto.getRandomValues(new Uint8Array(16)); return [...b].map(x => A[x & 31]).join(''); };
  const sha = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(x => x.toString(16).padStart(2, '0')).join('');
  const roomDoor = async id => PREFIX + 'r' + (await sha('telegrf-room-door|' + id)).slice(0, 24);
  const roomProof = async (id, who) => (await sha('telegrf-room|' + id + '|' + who)).slice(0, 32);
  const roomLink = r => 'https://telegrf.com/#room=' + r.id + '~' + encodeURIComponent(r.name);
  const cleanRoomName = s => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 30);
  let knockWait = null;   // the doorbell we're ringing right now
  function knock(r) {
    return new Promise(async res => {
      if (!peer || !peer.open) { res(null); return; }
      const door = await roomDoor(r.id), proof = await roomProof(r.id, peer.id);
      let done = false; const finish = v => { if (done) return; done = true; knockWait = null; clearTimeout(t); try { c.close(); } catch (_) {} res(v); };
      knockWait = { door, fail: () => finish(null) };
      const c = peer.connect(door, { reliable: true, serialization: 'raw' });
      const t = setTimeout(() => finish(null), 7000);
      c.on('open', () => { try { c.send(JSON.stringify({ t: 'knock', proof })); } catch (_) {} });
      c.on('data', d => { let m; try { m = JSON.parse(d); } catch (_) { return; } if (m.t === 'door' && typeof m.id === 'string' && m.id.startsWith(PREFIX) && m.id.length < 40) finish(m.id); });
      c.on('error', () => finish(null));
    });
  }
  function claimDoor(r) {
    return new Promise(async res => {
      if (roomPeer) { res(true); return; }
      const id = await roomDoor(r.id);
      const p = new Peer(id, Object.assign({ debug: 0, config: { iceServers } }, CFG.PEER_SERVER || {}));
      let done = false; const finish = v => { if (done) return; done = true; clearTimeout(t); if (!v) { try { p.destroy(); } catch (_) {} } res(v); };
      const t = setTimeout(() => finish(false), 9000);
      p.on('open', () => { if (curRoom !== r) { finish(false); return; } roomPeer = p; finish(true); });
      p.on('error', e => { if (roomPeer === p && ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(e.type)) { dropDoor(); return; } finish(false); });
      p.on('disconnected', () => { if (roomPeer === p) dropDoor(); });
      // Someone rang: if they know the room, tell them where to find us. Then hang up the doorbell line.
      p.on('connection', c => {
        c.on('data', async d => {
          let m; try { m = JSON.parse(d); } catch (_) { return; }
          if (m.t === 'knock' && curRoom && typeof m.proof === 'string' && m.proof === await roomProof(curRoom.id, c.peer) && peer && peer.open && !(members().length >= MAX_PEOPLE - 1)) {
            try { c.send(JSON.stringify({ t: 'door', id: peer.id })); } catch (_) {}
          }
          setTimeout(() => { try { c.close(); } catch (_) {} }, 1500);
        });
      });
    });
  }
  function dropDoor() { const p = roomPeer; roomPeer = null; if (p) try { p.destroy(); } catch (_) {} }
  async function enterRoom(r) {
    if (roomBusy) return;
    if (inSession && curRoom !== r) { note(T('Leave this call first, then open the room.'), 'warn'); return; }
    if (!peer || !peer.open) { reconnectNow(); note(T('Reconnecting to the pairing service. Try again in a few seconds.')); return; }
    roomBusy = true; curRoom = r; r.at = Date.now(); saveRooms(); renderRoomBar(T('Opening {0}…', r.name));
    try {
      for (let i = 0; i < 3 && curRoom === r; i++) {
        const host = await knock(r);
        if (curRoom !== r) return;
        if (host && host !== peer.id) { renderRoomBar(T('Joining {0}…', r.name)); connectTo(host.slice(PREFIX.length), { room: r }); return; }
        if (await claimDoor(r)) { renderRoomBar(); return; }
        await new Promise(z => setTimeout(z, 800 + Math.random() * 1200));
      }
      if (curRoom === r) { leaveRoom(); note(T("Couldn't open the room. Check the connection and try again."), 'warn'); }
    } finally { roomBusy = false; }
  }
  function leaveRoom() { dropDoor(); curRoom = null; renderRoomBar(); renderRooms(); }
  // In a room's call and nobody holds the doorbell (the holder left): one of us takes it over.
  async function keepDoor() {
    if (!curRoom || roomPeer || roomBusy || !peer || !peer.open) return;
    const r = curRoom; roomBusy = true;
    try { const host = await knock(r); if (curRoom === r && !host) await claimDoor(r); } finally { roomBusy = false; }
  }
  setInterval(keepDoor, 15000);
  function renderRoomBar(busy) {
    const bar = $('#roombar'); if (!bar) return;
    const on = !!curRoom && !inSession;
    bar.hidden = !on; if (!on) return;
    $('#roombarname').textContent = curRoom.name;
    $('#roombartext').textContent = busy || T("You're in the room. Friends who open it will join you here.");
  }
  function renderRooms() {
    const ul = $('#roomlist'); if (!ul) return; ul.textContent = '';
    for (const r of [...rooms].sort((a, b) => (b.at || 0) - (a.at || 0))) {
      const li = document.createElement('li'); li.className = 'room' + (curRoom === r ? ' here' : '');
      const n = document.createElement('button'); n.type = 'button'; n.className = 'roomname'; n.textContent = r.name;
      n.addEventListener('click', () => enterRoom(r));
      const sh = document.createElement('button'); sh.type = 'button'; sh.className = 'roomshare'; sh.setAttribute('aria-label', T('Share {0}', r.name));
      sh.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 13v5.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      sh.addEventListener('click', () => shareRoom(r));
      const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'roomrm'; rm.setAttribute('aria-label', T('Remove {0}', r.name)); rm.textContent = '×';
      rm.addEventListener('click', () => { if (!confirm(T('Remove {0} from this phone? You can join again with the link.', r.name))) return; if (curRoom === r && !inSession) leaveRoom(); rooms = rooms.filter(x => x !== r); saveRooms(); });
      const go = document.createElement('button'); go.type = 'button'; go.className = 'roomgo'; go.textContent = curRoom === r ? T('Open') : T('Join');
      go.addEventListener('click', () => enterRoom(r));
      li.append(n, sh, rm, go); ul.append(li);
    }
    $('#norooms').hidden = rooms.length > 0;
  }
  async function shareRoom(r) {
    const link = roomLink(r), text = T('Join my Telegrf room "{0}": {1}', r.name, link);
    try { if (navigator.share && !NATIVE) { await navigator.share({ title: r.name, text: T('Join my Telegrf room "{0}"', r.name), url: link }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); note(T('Room link copied. Send it to your friends.')); } catch (_) { prompt(T('Copy this link:'), link); }
  }
  function addRoom(id, name) {
    let r = rooms.find(x => x.id === id);
    if (!r) { r = { id, name: cleanRoomName(name) || T('Room'), at: Date.now() }; rooms.unshift(r); saveRooms(); }
    return r;
  }
  $('#newroom').addEventListener('click', () => { $('#roomname').value = ''; $('#roomsheet').hidden = false; $('#roomname').focus(); });
  $('#roomclose').addEventListener('click', () => { $('#roomsheet').hidden = true; });
  $('#roommake').addEventListener('click', () => {
    const name = cleanRoomName($('#roomname').value); if (!name) { $('#roomname').focus(); return; }
    const r = addRoom(newRoomId(), name); $('#roomsheet').hidden = true; shareRoom(r); enterRoom(r);
  });
  $('#roomname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#roommake').click(); } });
  $('#roombarshare').addEventListener('click', () => { if (curRoom) shareRoom(curRoom); });
  $('#roombarleave').addEventListener('click', () => leaveRoom());
  // Opened from a room link: add it, and open it once we're online.
  let pendingRoom = null;
  (() => {
    const m = location.hash.match(/^#room=([a-z2-7]{16})(?:~(.*))?$/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    let name = ''; try { name = decodeURIComponent(m[2] || ''); } catch (_) {}
    pendingRoom = addRoom(m[1], name);
  })();
  renderRooms();

  $('#addcontact').addEventListener('click', () => openContact(null));
  // v105: saving someone after a call (or from their card) opens the contact sheet, so you see and can fix their name
  // and photo; if they never added a name, it asks you for one
  function openContactSave(p) {
    if (!p || !NUM_RE.test(p.n)) return;
    const c = contactOf(p.n);
    editing = p.n; ctPhoto = (c && c.photo) || p.photo || ''; ctPhotoShow();
    $('#ct-h').textContent = T('Save contact'); $('#ctsave').textContent = T('Save');
    $('#ctname').value = (c && c.name) || p.name || '';
    $('#cthint').hidden = !!$('#ctname').value.trim();
    $('#ctnow').hidden = true;
    $('#ctnum').value = fmtNum(p.n); $('#ctnum').disabled = true;
    $('#ctcall').hidden = true; $('#ctremove').hidden = true;
    $('#contactsheet').hidden = false; $('#ctname').focus(); if ($('#ctname').value) $('#ctname').select();
  }
  async function smallPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const W = 480, H = 600, c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
      g.drawImage(img, (W - w) / 2, (H - h) * 0.35, w, h);
      return c.toDataURL('image/jpeg', 0.85);
    } finally { URL.revokeObjectURL(url); }
  }
  $('#ctfile').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    try { ctPhoto = await smallPhoto(f); ctPhotoShow(); } catch (_) { note(T("Couldn't use that picture. Try a different photo."), 'warn'); }
  });
  $('#ctname').addEventListener('input', () => { if ($('#ctname').value.trim()) $('#cthint').hidden = true; });
  renderStart();
  $('#ctnow').addEventListener('click', () => { const c = contactOf(editing); if (c && c.now) { $('#ctname').value = c.now; $('#ctnow').hidden = true; $('#ctname').focus(); } });
  $('#ctclose').addEventListener('click', () => { $('#contactsheet').hidden = true; });
  $('#contactsheet').addEventListener('click', e => { if (e.target.id === 'contactsheet') $('#contactsheet').hidden = true; });
  $('#ctnum').addEventListener('input', e => { const d = digits(e.target.value).slice(0, 8); e.target.value = d.length > 4 ? fmtNum(d) : d; });
  $('#ctsave').addEventListener('click', () => {
    const n = editing || digits($('#ctnum').value);
    if (!NUM_RE.test(n)) { note(T('Type their 8-digit Telegrf number.'), 'warn'); $('#ctnum').focus(); return; }
    if (n === myNum) { note(T("That's your own number."), 'warn'); return; }
    const nm = $('#ctname').value.trim(), had = contactOf(n);
    addContact(n, nm, ctPhoto);
    { const c = contactOf(n); if (c) { const tg = $('#cttag').value, nt = clean($('#ctnote').value, 300); if (CT_TAGS[tg]) c.tag = tg; else delete c.tag; if (nt) c.note = nt; else delete c.note; saveContacts(); } }
    { const c = contactOf(n); if (c && !ctPhoto && c.photo && had) { delete c.photo; saveContacts(); } }   // photo removed in the sheet
    $('#contactsheet').hidden = true; note(had ? '' : T('Saved to your contacts.'));
    offerSave(); renderStart();
  });
  $('#ctcall').addEventListener('click', () => { const n = editing; $('#contactsheet').hidden = true; if (n) callNumber(n); });
  $('#ctremove').addEventListener('click', () => { if (editing) removeContact(editing); $('#contactsheet').hidden = true; });
  $('#sharenum').addEventListener('click', async () => {
    const link = numLink(); const b = $('#sharenum');
    try { if (navigator.share) { await navigator.share({ title: T('Call me on Telegrf'), text: T('My Telegrf number is {0}', fmtNum(myNum)), url: link }); return; } } catch (_) { return; }
    try { await navigator.clipboard.writeText(link); b.textContent = T('Link copied'); } catch (_) { b.textContent = link; }
    setTimeout(() => { b.textContent = T('Share'); }, 2500);
  });
  function numLink() { const base = shareLink(); return base ? base.replace(/#.*$/, '') + '#n=' + myNum : fmtNum(myNum); }
  // After a call: offer to save the people who were in it.
  let savePending = [];
  function offerSave() {
    savePending = savePending.filter(p => !contactOf(p.n) && !blockedNums.has(p.n));
    const p = savePending[0];
    $('#savecard').hidden = !p;
    if (p) $('#savetext').textContent = T('Save {0} to your contacts?', p.name || fmtNum(p.n));
  }
  $('#savedo').addEventListener('click', () => { const p = savePending.shift(); offerSave(); if (p) openContactSave(p); });
  $('#saveno').addEventListener('click', () => { savePending.shift(); offerSave(); });
  function noteForSaving() {
    savePending = members().filter(L => L.numOk && L.num && !contactOf(L.num) && !blockedNums.has(L.num)).map(L => ({ n: L.num, name: L.user, photo: L.photo }));
  }
  function renderPersonNum(L) {
    const has = !!(L && L.numOk && L.num);
    $('#psnumrow').hidden = !has;
    if (!has) return;
    $('#psnum').textContent = fmtNum(L.num);
    const saved = !!contactOf(L.num);
    $('#pssave').textContent = saved ? T('In your contacts') : T('Save to contacts'); $('#pssave').disabled = saved;
  }
  $('#pssave').addEventListener('click', () => { const L = personL; if (L && L.numOk) { openContactSave({ n: L.num, name: L.user, photo: L.photo }); const keep = L; const t = setInterval(() => { if ($('#contactsheet').hidden) { clearInterval(t); renderPersonNum(keep); } }, 300); } });

  // ----- calling a number -----
  let ringing = null;   // { n, name, L, token, timer, pushed }
  function showCalling(c) {
    $('#call-h').textContent = T('Calling {0}…', c ? contactLabel(c) : fmtNum(ringing.n));
    contactAvatar($('#callav'), c || { n: ringing.n });
    $('#callstatus').textContent = T('Connecting…');
    $('#callsheet').hidden = false; $('#callcancel').focus();
  }
  const setRingStatus = t => { $('#callstatus').textContent = t; };
  function endRinging(msg, kind, answered) {
    const r = ringing; if (!r) return;
    ringing = null; clearTimeout(r.timer); clearInterval(r.again); $('#callsheet').hidden = true; setConnecting(false);
    if (r.token) ctrlFetch('/api/ring/off', answered ? { token: r.token, answered: 1 } : { token: r.token }).catch(() => {});   // stop their phone ringing (a missed-call note unless they picked up)
    if (msg) note(msg, kind || 'warn');
  }
  async function callNumber(n) {
    if (!NUM_OK() || !NUM_RE.test(n)) return;
    if (n === myNum) { note(T("That's your own number."), 'warn'); return; }
    if (ringing) return;
    if (!peer || !peer.open) { reconnectNow(); note(T('Reconnecting to the pairing service. Try again in a few seconds.')); return; }
    if (!flags.connections) { note(T('New connections are paused right now. Try again later.'), 'warn'); return; }
    const id = PREFIX + 'n' + n, L0 = links.get(id);
    if (L0 && L0.member && !L0.gone) { note(T('That device is already in this call.')); return; }
    if (L0) { clearTimeout(L0.dialTimer); if (L0.conn) { L0.conn._retired = true; try { L0.conn.close(); } catch (_) {} } links.delete(id); }
    note('');
    const c = contactOf(n);
    ringing = { n, name: c ? contactLabel(c) : fmtNum(n), at: Date.now() };
    const r0 = ringing;
    showCalling(c);
    // First try their phone directly, in case Telegrf is open there.
    const pass = await getPass('dial', id);
    if (ringing !== r0) return;
    if (pass.refused) { endRinging(pass.refused); return; }
    const L = newLink(id); L.dialer = true; L.callNum = n; L.ticket = pass.ticket || null; links.set(id, L); r0.L = L;
    dial(L, 9000, () => { if (links.get(id) === L && !L.member) links.delete(id); if (ringing === r0 && r0.L === L) ringByPush(); });
  }
  // Whoever answered on that number couldn't prove it's theirs: hang up and ring the real phone instead.
  function notReallyThem(L) {
    sendTo(L, { t: 'bye' }); if (L.conn) L.conn._bye = true; dropLink(L);
    if (ringing && ringing.L === L) ringByPush();
  }
  async function ringByPush() {
    const r0 = ringing; if (!r0 || r0.pushed) return;
    r0.pushed = true; r0.L = null;
    if (flags.ring === false) { endRinging(T("{0} can't be reached right now. They need to open Telegrf.", r0.name)); return; }
    setRingStatus(T('Ringing…'));
    const ts = Date.now();
    let res = null;
    try {
      res = await ctrlFetch('/api/ring', { to: r0.n, from: myNum || '', code: myCode, ts, dk: DEVICE_KEY, name: myName.trim(),
        sig: myNum ? await numSign('ring|' + r0.n + '|' + myCode + '|' + ts) : '' });
    } catch (_) {}
    if (ringing !== r0) return;
    if (res && res.ok && res.j.token) {
      r0.token = res.j.token; r0.timer = setTimeout(() => { if (ringing === r0) endRinging(T('No answer from {0}.', r0.name)); }, 45000);
      // Every few seconds: chime their phone again (a phone that can only show a notification), and see if they declined.
      r0.again = setInterval(async () => {
        if (ringing !== r0) { clearInterval(r0.again); return; }
        let a = null; try { a = await ctrlFetch('/api/ring/again', { token: r0.token }); } catch (_) {}
        if (ringing === r0 && a && a.ok && a.j.gone) { r0.token = null; endRinging(T("{0} didn't answer.", r0.name)); }
      }, 7000);
      return;
    }
    endRinging(res && res.status === 429 ? T('Too many calls. Wait a few minutes and try again.')
      : T("{0} can't be reached right now. They need to open Telegrf, or turn on ringing in their settings.", r0.name));
  }
  $('#callcancel').addEventListener('click', () => {
    const r = ringing; if (!r) return;
    if (r.L && !r.L.member) { sendTo(r.L, { t: 'bye' }); if (r.L.conn) r.L.conn._bye = true; dropLink(r.L); }
    endRinging(''); setConnecting(false); note('');
  });
  // The person we rang is calling back from their notification: let them straight in.
  const ringAnswer = L => !!(ringing && ringing.token && L.ringTk && L.ringTk === ringing.token);

  // ----- being rung -----
  function ringerName(p) {
    const c = contactOf(p.from);
    return c ? contactLabel(c) : (p.name ? String(p.name).slice(0, 40) : p.from ? fmtNum(p.from) : T('Someone'));
  }
  function answerRing(p) {
    if (!p || !/^\d{6}$/.test(p.code || '') || typeof p.token !== 'string') return;
    if (ringDone.has(p.token)) return; markRingDone(p.token);
    $('#ringsheet').hidden = true; stopRingTone();
    closeRingNotes(p.token);
    if (p.from && blockedNums.has(p.from)) return;
    if (Date.now() - (+p.ts || 0) > 90000) { note(T('Missed call from {0}.', ringerName(p)), 'warn'); return; }
    if (!peer || !peer.open) { pendingAnswer = p; return; }
    connectTo(p.code, { ringToken: p.token });
  }
  let pendingAnswer = null, ringShown = null, ringTone = null;
  // Calls that were answered, declined or ended: never show (or ring for) them again.
  const ringDone = new Set((() => { try { return JSON.parse(localStorage.getItem('cher-ringdone') || '[]'); } catch (_) { return []; } })());
  function markRingDone(token) { if (!token) return; ringDone.add(token); try { const sw = navigator.serviceWorker && navigator.serviceWorker.controller; if (sw) sw.postMessage({ cher: 'ringdone', token }); } catch (_) {} try { localStorage.setItem('cher-ringdone', JSON.stringify([...ringDone].slice(-30))); } catch (_) {} }
  function ringOff(token, missed) {
    markRingDone(token);
    if (ringShown && ringShown.token === token) { const p = ringShown; ringShown = null; $('#ringsheet').hidden = true; stopRingTone(); if (missed) note(T('Missed call from {0}.', ringerName(p)), 'warn'); }
    closeRingNotes(token);
  }
  function showRing(p) {
    if (!p || (p.from && blockedNums.has(p.from)) || Date.now() - (+p.ts || 0) > 60000 || ringDone.has(p.token) || (ringShown && ringShown.token === p.token)) return;
    ringShown = p;
    $('#ring-h').textContent = T('{0} is calling', ringerName(p));
    $('#ringnum').textContent = p.from ? fmtNum(p.from) + (contactOf(p.from) ? '' : ' · ' + T('Not in your contacts')) : '';
    contactAvatar($('#ringav'), contactOf(p.from) || { name: p.name });
    $('#ringsheet').hidden = false; $('#ringyes').focus();
    startRingTone();
    setTimeout(() => { if (ringShown === p) { ringShown = null; markRingDone(p.token); $('#ringsheet').hidden = true; stopRingTone(); note(T('Missed call from {0}.', ringerName(p)), 'warn'); } }, 45000);
  }
  function startRingTone() { stopRingTone(); const go = () => { buzz([400, 200, 400]); playSound(TEXT_SOUND, vol('ring')); }; go(); ringTone = setInterval(go, 2500); }
  function stopRingTone() { clearInterval(ringTone); ringTone = null; }
  $('#ringyes').addEventListener('click', () => { const p = ringShown; ringShown = null; answerRing(p); });
  $('#ringno').addEventListener('click', () => { const p = ringShown; ringShown = null; $('#ringsheet').hidden = true; stopRingTone(); if (p) { markRingDone(p.token); closeRingNotes(p.token); ctrlFetch('/api/ring/off', { token: p.token, callee: 1 }).catch(() => {}); } });
  async function closeRingNotes(token) {
    try { const reg = await navigator.serviceWorker.getRegistration(); if (reg) for (const n of await reg.getNotifications({ tag: 'ring-' + token })) n.close(); } catch (_) {}
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
    const d = e.data || {};
    if (d.cher === 'ring' && document.visibilityState === 'visible') showRing(d.p);
    if (d.cher === 'answer') answerRing(d.p);
    if (d.cher === 'ringoff') ringOff(d.token, !d.declined);
    if (d.cher === 'askyes' && asking) answerAsk(true);
    if (d.cher === 'askno' && asking) answerAsk(false);
  });
  window.__cherRingPush = p => showRing(p);          // automated tests: a ring arriving while the app is open
  window.__cherRingAnswer = p => answerRing(p);      // automated tests: tapping the notification
  // Opened from a ring notification.
  (() => {
    const m = location.hash.match(/^#ring=([^&]+)/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try { pendingAnswer = JSON.parse(decodeURIComponent(m[1])); } catch (_) {}
  })();
  // Opened from someone's number link: get ready to call them.
  (() => {
    const m = location.hash.match(/^#n=([1-9]\d{7})$/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    $('#theircode').value = fmtNum(m[1]); $('#connect').textContent = T('Call');
    setTimeout(() => note(T('Tap Call to ring {0}.', fmtNum(m[1]))), 600);
  })();
  function afterPeerOpen() {
    startInbox();
    if (pendingRoom) { const r = pendingRoom; pendingRoom = null; setTimeout(() => enterRoom(r), 300); }
    if (pendingAnswer) { const p = pendingAnswer; pendingAnswer = null; answerRing(p); }
  }

  // ----- ringing when the app is closed -----
  const PUSH_OK = () => !NATIVE && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && location.protocol === 'https:';
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const STANDALONE = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  function renderRingSetting() {
    const sw = $('#pref-ring'), on = store.get('cher-ring') === '1';
    const fake = !!window.__cherFakeSub;
    const can = fake || (NATIVE ? nativeRing.ok : PUSH_OK() && !(IOS && !STANDALONE));
    sw.checked = on && can; sw.disabled = !can || !myNum;
    $('#ringnote').textContent = NATIVE ? (nativeRing.ok ? T('People with your number can ring this phone, even when Telegrf is closed.') : nativeRing.checked ? T('Ringing when Telegrf is closed is being set up. For now, calls ring while Telegrf is open or in the background.') : T('Checking…'))
      : IOS && !STANDALONE && !fake ? T('On iPhone, add Telegrf to your Home Screen first (Share, then Add to Home Screen) and open it from there.')
      : !can ? T("This browser can't show rings.")
      : T('People with your number can ring this phone, even when Telegrf is closed.');
    $('#pref-who').value = ringPolicy();
  }
  async function pushSub(create) {
    if (window.__cherFakeSub) return window.__cherFakeSub;
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && create) {
      const k = await ctrlFetch('/api/push/key'); if (!k.ok || !k.j.key) throw new Error('key');
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(k.j.key) });
    }
    return sub ? JSON.parse(JSON.stringify(sub)) : null;
  }
  // The Android app rings through Firebase instead of web push; the iPhone app through Apple.
  const nativeSub = () => nativeRing.apns ? { apns: nativeRing.token, dev: nativeRing.dev } : { fcm: nativeRing.token };
  async function checkNativeRing() {
    if (!NATIVE) return;
    try {
      const [t, k] = await Promise.all([nat('fcmToken'), ctrlFetch('/api/push/key')]);
      // Android rings through Firebase; iPhone through Apple's call service (PushKit).
      nativeRing.apns = !!(t && t.apns); nativeRing.dev = !!(t && t.dev);
      nativeRing.ok = !!(t && t.ok && t.token && k.ok && (nativeRing.apns ? k.j.apns : k.j.fcm)); nativeRing.token = t && t.token || '';
    } catch (_) { nativeRing.ok = false; }
    nativeRing.checked = true; renderRingSetting();
    // Firebase sometimes gives a phone a new address: keep the website's copy current.
    if (nativeRing.ok && store.get('cher-ring') === '1' && myNum && nativeRing.token !== store.get('cher-ringsub')) {
      const r = await syncNumber({ sub: nativeSub() }); if (r && r.ok) store.set('cher-ringsub', nativeRing.token);
    }
  }
  async function setRinging(on) {
    if (NATIVE) {
      if (on) {
        try { await nat('notifyPermission'); } catch (_) {}
        if (!nativeRing.ok) { store.set('cher-ring', '0'); renderRingSetting(); return; }
        const r = await syncNumber({ sub: nativeSub() });
        if (!r || !r.ok) { store.set('cher-ring', '0'); renderRingSetting(); note(T("Couldn't turn on ringing. Check the connection and try again."), 'warn'); return; }
        store.set('cher-ring', '1'); store.set('cher-ringsub', nativeRing.token);
      } else { store.set('cher-ring', '0'); await syncNumber({ sub: null }); }
      renderRingSetting(); return;
    }
    if (on) {
      if (!window.__cherFakeSub) {
        let perm = 'denied'; try { perm = await Notification.requestPermission(); } catch (_) {}
        if (perm !== 'granted') { store.set('cher-ring', '0'); renderRingSetting(); note(T('Notifications are blocked for Telegrf. Allow them in your browser settings, then try again.'), 'warn'); return; }
      }
      let sub = null; try { sub = await pushSub(true); } catch (_) {}
      const r = sub ? await syncNumber({ sub }) : null;
      if (!r || !r.ok) { store.set('cher-ring', '0'); renderRingSetting(); note(T("Couldn't turn on ringing. Check the connection and try again."), 'warn'); return; }
      store.set('cher-ring', '1'); store.set('cher-ringsub', sub.endpoint);
    } else {
      store.set('cher-ring', '0');
      try { if (!window.__cherFakeSub) { const reg = await navigator.serviceWorker.ready; const s = await reg.pushManager.getSubscription(); if (s) await s.unsubscribe(); } } catch (_) {}
      await syncNumber({ sub: null });
    }
    renderRingSetting();
  }
  $('#pref-ring').addEventListener('change', e => setRinging(e.target.checked));
  $('#pref-who').addEventListener('change', e => { store.set('cher-ringwho', e.target.value === 'contacts' ? 'contacts' : 'anyone'); syncNumber(); });
  // Keep the website's copy of our notification address up to date (browsers sometimes change it).
  async function checkRingSub() {
    if (store.get('cher-ring') !== '1' || !myNum) return;
    try { const sub = await pushSub(false); if (sub && sub.endpoint !== store.get('cher-ringsub')) { const r = await syncNumber({ sub }); if (r && r.ok) store.set('cher-ringsub', sub.endpoint); } } catch (_) {}
  }
  // Words for the notification, in this phone's language (the service worker has no copy of them).
  async function shareRingWords() {
    try {
      const c = await caches.open('cher-ui');
      await c.put('/__cher-ui', new Response(JSON.stringify({ calling: T('{0} is calling', '{0}'), tap: T('Tap to answer'), answer: T('Answer'), decline: T('Decline'), someone: T('Someone'), missed: T('Missed call from {0}.', '{0}').replace(/\.$/, '') }), { headers: { 'Content-Type': 'application/json' } }));
    } catch (_) {}
  }
  function blockNumber(n) { if (!NUM_RE.test(n || '')) return; blockedNums.add(n); store.set('cher-blocknums', JSON.stringify([...blockedNums].slice(-500))); syncNumber(); if (window.__cherSafety) bkSoon(); }
  renderNumber(); renderContacts();
  if (NUM_OK()) { claimNumber(); setTimeout(checkRingSub, 4000); shareRingWords(); }
  window.__cherNum = () => ({ num: myNum, inbox: !!(inbox && inbox.open), contacts: contacts.map(c => c.n), ringing: ringing && { n: ringing.n, pushed: !!ringing.pushed, token: ringing.token || '' } });

  // ---------- keeping your number: passkey, backup code, moving phones, a new number ----------
  // Your number, contacts, name and photo can be saved, locked, on the website. They're locked on this phone with
  // a random key; that key is itself locked by your passkey (Face ID / fingerprint, kept by Apple or Google, so it
  // survives clearing the browser) and/or by a backup code you keep. The website only ever sees locked data.
  const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const hexOf = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const fromHex = h => Uint8Array.from(h.match(/../g).map(x => parseInt(x, 16)));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  let bk = (() => { try { const j = JSON.parse(store.get('cher-bk') || 'null'); return j && /^[0-9a-f]{32}$/.test(j.id || '') ? j : null; } catch (_) { return null; } })();
  const saveBk = () => store.set('cher-bk', bk ? JSON.stringify(bk) : '');
  const isSafe = () => !!(bk && (bk.pk || bk.code));
  const PK_OK = () => !NATIVE && !!window.PublicKeyCredential && !!navigator.credentials && window.isSecureContext;
  const makeBackupCode = () => { let s = ''; for (const x of rnd(20)) s += B32[x & 31]; return s.match(/.{5}/g).join('-'); };
  const normCode = c => String(c || '').toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V').replace(/[^0-9A-Z]/g, '');
  const codeOk = c => c.length === 20 && [...c].every(ch => B32.includes(ch));
  const codeId = async c => hexOf(await crypto.subtle.digest('SHA-256', te8.encode('cher-code-id|' + c))).slice(0, 32);
  async function codeKey(c) {
    const base = await crypto.subtle.importKey('raw', te8.encode(c), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: te8.encode('cher-code-key-v1'), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function prfKey(secret) {
    const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te8.encode('cher-backup'), info: te8.encode('passkey wrap') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const prfSalt = async () => new Uint8Array(await crypto.subtle.digest('SHA-256', te8.encode('cher-backup-prf-v1')));
  async function seal(key, bytes) { const iv = rnd(12); return { iv: b64uBytes(iv), ct: b64uBytes(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; }
  async function unseal(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(box.iv) }, key, unb64u(box.ct))); }
  const boxKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  function startBk() { if (!bk) { bk = { id: hexOf(rnd(16)), token: hexOf(rnd(16)), k: b64uBytes(rnd(32)), pk: false, code: false }; saveBk(); } return bk; }
  function bkPayload() {
    let key = null; try { key = JSON.parse(store.get('cher-numkey') || 'null'); } catch (_) {}
    return { v: 1, num: myNum, key, contacts, name: myName.trim(), photo: myPhoto, blockedNums: [...blockedNums], blocked: [...blocked],
      ringwho: ringPolicy(), bk: { id: bk.id, token: bk.token, k: bk.k } };
  }
  let lastBk = '';
  async function bkSave(extra) {
    const plain = JSON.stringify(bkPayload());
    const data = await seal(await boxKey(unb64u(bk.k)), te8.encode(plain));
    try {
      const r = await ctrlFetch('/api/backup/save', { id: bk.id, token: bk.token, data, ...(extra || {}) }, 15000);
      if (r.ok) lastBk = plain;
      return r;
    } catch (_) { return null; }
  }
  // Keep the saved copy up to date when contacts, name, photo or the number change (checked now and then).
  let bkTimer = null;
  function bkSoon() { clearTimeout(bkTimer); bkTimer = setTimeout(bkCheck, 8000); }
  function bkCheck() { if (isSafe() && myNum && JSON.stringify(bkPayload()) !== lastBk) bkSave(); }
  setInterval(bkCheck, 60000);
  const keepStorage = () => { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) {} };

  async function protectWithPasskey() {
    if (!PK_OK() || !myNum) return;
    startBk(); keepStorage();
    const salt = await prfSalt();
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: {
        rp: { name: 'Telegrf', id: location.hostname },
        user: { id: fromHex(bk.id), name: 'Telegrf ' + fmtNum(myNum), displayName: (myName.trim() ? myName.trim() + ' · ' : '') + 'Telegrf ' + fmtNum(myNum) },
        challenge: rnd(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'required' },
        extensions: { prf: { eval: { first: salt } } } } });
    } catch (e) { if (!e || e.name !== 'NotAllowedError') numNote(T("Couldn't make a passkey on this phone. Use a backup code instead."), 'warn'); return; }
    const ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
    if (!ext.prf || ext.prf.enabled === false) { numNote(T("This phone's passkeys can't protect a number yet. Use a backup code instead."), 'warn'); return; }
    let secret = ext.prf.results && ext.prf.results.first;
    if (!secret) {
      try {
        const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: cred.rawId }],
          userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
        const e2 = a.getClientExtensionResults(); secret = e2.prf && e2.prf.results && e2.prf.results.first;
      } catch (_) {}
    }
    if (!secret) { numNote(T("This phone's passkeys can't protect a number yet. Use a backup code instead."), 'warn'); return; }
    const pk = await seal(await prfKey(secret), unb64u(bk.k));
    const r = await bkSave({ pk });
    if (!r || !r.ok) { numNote(T("Couldn't save. Check the connection and try again."), 'warn'); return; }
    bk.pk = true; saveBk(); renderSafety(); numNote(T('Done. Your number and contacts are protected by your passkey.'));
  }
  async function makeCode() {
    if (!myNum) return null;
    startBk(); keepStorage();
    const code = makeBackupCode(), nc = normCode(code);
    const box = await seal(await codeKey(nc), unb64u(bk.k));
    const r = await bkSave({ code: { ...box, cid: await codeId(nc) } });
    if (!r || !r.ok) { numNote(T("Couldn't save. Check the connection and try again."), 'warn'); return null; }
    bk.code = true; bk.codeText = code; saveBk(); renderSafety();
    return code;
  }
  function showCode(code, moving) {
    $('#ns-code').hidden = false; $('#ns-codetext').textContent = code;
    setTimeout(() => $('#ns-code').scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
    $('#ns-codeh').textContent = moving ? T('On your new phone, open Telegrf and scan this, or type the code under "Restore a saved number".') : T('Write this down or take a screenshot, and keep it private: anyone with this code can take your number.');
    const qr = $('#ns-qr'); qr.innerHTML = ''; qr.hidden = !moving;
    const base = shareLink();
    if (moving && base && typeof QRCode !== 'undefined') new QRCode(qr, { text: base.replace(/#.*$/, '') + '#restore=' + normCode(code), width: 200, height: 200, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
  }
  // Getting it back: with the passkey, or with the code.
  async function restoreWithPasskey() {
    if (!PK_OK()) return;
    const salt = await prfSalt();
    let a;
    try { a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } }); }
    catch (e) { if (!e || e.name !== 'NotAllowedError') numNote(T('No saved number was found on this phone.'), 'warn'); return; }
    const ext = a.getClientExtensionResults ? a.getClientExtensionResults() : {};
    const secret = ext.prf && ext.prf.results && ext.prf.results.first;
    const uh = a.response && a.response.userHandle;
    if (!secret || !uh) { numNote(T('No saved number was found on this phone.'), 'warn'); return; }
    const r = await ctrlFetch('/api/backup/' + hexOf(uh)).catch(() => null);
    if (!r || !r.ok || !r.j.pk) { numNote(T('No saved number was found on this phone.'), 'warn'); return; }
    try { const K = await boxKey(await unseal(await prfKey(secret), r.j.pk)); await askRestore(JSON.parse(new TextDecoder().decode(await unseal(K, r.j.data))), r.j); }
    catch (_) { numNote(T("Couldn't open the saved number."), 'warn'); }
  }
  async function restoreWithCode(raw) {
    const c = normCode(raw);
    if (!codeOk(c)) { numNote(T('A backup code has 20 letters and numbers.'), 'warn'); return; }
    numNote(T('Opening your saved number…'));
    const r = await ctrlFetch('/api/backup/code/' + await codeId(c)).catch(() => null);
    if (!r || !r.ok || !r.j.code) { numNote(r && r.status === 429 ? T('Too many tries. Wait a while and try again.') : T('No saved number matches that code.'), 'warn'); return; }
    try { const K = await boxKey(await unseal(await codeKey(c), r.j.code)); await askRestore(JSON.parse(new TextDecoder().decode(await unseal(K, r.j.data))), r.j, raw); }
    catch (_) { numNote(T('No saved number matches that code.'), 'warn'); }
  }
  let restoring = null;
  function askRestore(p, rec, codeText) {
    if (!p || !NUM_RE.test(p.num || '') || !p.key || !p.bk) { numNote(T("Couldn't open the saved number."), 'warn'); return; }
    if (p.num === myNum) { numNote(T('This phone already has that number.')); return; }
    restoring = { p, rec, codeText };
    $('#ns-restoreq').textContent = T('Use {0} on this phone? Its {1} contacts come back too. This phone\'s current number {2} will be given up.', fmtNum(p.num), (p.contacts || []).length, fmtNum(myNum) || '—');
    $('#ns-confirm').hidden = false; $('#ns-confirm').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('#ns-restoreyes').focus({ preventScroll: true });
  }
  async function doRestore() {
    const x = restoring; restoring = null; if (!x) return;
    const p = x.p;
    if (myNum && myNum !== p.num) await releaseNumber();   // the number this phone was just given isn't needed
    store.set('cher-num', p.num); store.set('cher-numkey', JSON.stringify(p.key));
    store.set('cher-contacts', JSON.stringify(Array.isArray(p.contacts) ? p.contacts.slice(0, 500) : []));
    if (p.name) store.set('cher-name', String(p.name).slice(0, 30));
    if (typeof p.photo === 'string' && /^data:image\/jpeg;base64,/.test(p.photo)) store.set('cher-photo', p.photo);
    store.set('cher-blocknums', JSON.stringify(p.blockedNums || []));
    try { const b = new Set([...blocked, ...(p.blocked || [])]); localStorage.setItem('cher-blocked', JSON.stringify([...b].slice(-500))); } catch (_) {}
    if (p.ringwho) store.set('cher-ringwho', p.ringwho);
    store.set('cher-bk', JSON.stringify({ id: p.bk.id, token: p.bk.token, k: p.bk.k, pk: !!x.rec.pk, code: !!x.rec.code, codeText: x.codeText || '' }));
    store.set('cher-ringsub', '');   // tell the website where to ring this phone instead
    keepStorage();
    store.set('cher-restored', '1');
    location.replace(location.pathname + location.search);
  }
  async function releaseNumber() {
    if (!myNum) return;
    const ts = Date.now();
    try { await ctrlFetch('/api/number/release', { num: myNum, ts, sig: await numSign('release|' + myNum + '|' + ts) }); } catch (_) {}
  }
  // A brand-new number: the old one stops working, contacts stay.
  async function newNumber() {
    $('#ns-newconfirm').hidden = true;
    numNote(T('Getting your new number…'));
    await releaseNumber();
    if (inbox) { try { inbox.destroy(); } catch (_) {} inbox = null; }
    myNum = ''; store.set('cher-num', ''); store.set('cher-numkey', ''); numKeyP = null; numPubs.clear();
    store.set('cher-ringsub', '');
    await claimNumber();
    if (!myNum) { numNote(T("Couldn't get a new number. Check the connection and try again."), 'warn'); return; }
    await checkRingSub(); if (store.get('cher-ring') === '1') syncNumber();
    if (isSafe()) bkSave();
    renderSafety(); numNote(T('Your new number is {0}.', fmtNum(myNum)));
  }

  // ----- the "Your number" sheet -----
  function numNote(t, kind) { const el = $('#ns-note'); el.textContent = t || ''; el.className = 'nsnote' + (kind ? ' ' + kind : ''); el.hidden = !t; if (!t) return; if ($('#numsheet').hidden) note(t, kind); }
  function renderSafety() {
    const safe = isSafe();
    $('#ns-num').textContent = fmtNum(myNum) || '···· ····';
    $('#ns-status').textContent = !myNum ? '' : bk && bk.pk ? T('Protected with your passkey.') : bk && bk.code ? T('Protected with a backup code.') : T("Not protected yet. If you clear your browser or change phones, you'd lose this number and your contacts.");
    $('#ns-status').className = 'nsstatus' + (safe ? ' ok' : '');
    $('#ns-passkey').hidden = !PK_OK() || !myNum || !!(bk && bk.pk);
    $('#ns-makecode').textContent = bk && bk.code ? T('Show backup code') : T('Make a backup code');
    $('#ns-makecode').hidden = !myNum;
    $('#ns-restorepk').hidden = !PK_OK();
    $('#numprotect').hidden = !myNum || safe;
    $('#numsafe').hidden = !myNum || !safe;
    $('#protectcard').hidden = safe || !myNum || !contacts.length || store.get('cher-protectlater') === '1';
  }
  function openNumSheet() {
    for (const id of ['#ns-code', '#ns-confirm', '#ns-newconfirm', '#ns-restore']) $(id).hidden = true;
    numNote(''); renderSafety();
    $('#numsheet').hidden = false; $('#nsclose').focus();
  }
  $('#nummanage').addEventListener('click', openNumSheet);
  $('#numprotect').addEventListener('click', openNumSheet);
  $('#numsafe').addEventListener('click', openNumSheet);
  $('#numrestore').addEventListener('click', () => { openNumSheet(); $('#ns-restore').hidden = false; $('#ns-codein').focus(); });
  $('#nsclose').addEventListener('click', () => { $('#numsheet').hidden = true; });
  $('#numsheet').addEventListener('click', e => { if (e.target.id === 'numsheet') $('#numsheet').hidden = true; });
  $('#ns-passkey').addEventListener('click', protectWithPasskey);
  $('#ns-makecode').addEventListener('click', async () => { const c = bk && bk.code && bk.codeText ? bk.codeText : await makeCode(); if (c) showCode(c, false); });
  $('#ns-move').addEventListener('click', async () => { const c = bk && bk.code && bk.codeText ? bk.codeText : await makeCode(); if (c) showCode(c, true); });
  $('#ns-copycode').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('#ns-codetext').textContent); $('#ns-copycode').textContent = T('Copied'); setTimeout(() => { $('#ns-copycode').textContent = T('Copy'); }, 2000); } catch (_) {} });
  $('#ns-restoreopen').addEventListener('click', () => { $('#ns-restore').hidden = !$('#ns-restore').hidden; if (!$('#ns-restore').hidden) $('#ns-codein').focus(); });
  $('#ns-restorepk').addEventListener('click', restoreWithPasskey);
  $('#ns-restorecode').addEventListener('click', () => restoreWithCode($('#ns-codein').value));
  $('#ns-codein').addEventListener('keydown', e => { if (e.key === 'Enter') restoreWithCode($('#ns-codein').value); });
  $('#ns-restoreyes').addEventListener('click', doRestore);
  $('#ns-restoreno').addEventListener('click', () => { restoring = null; $('#ns-confirm').hidden = true; });
  $('#ns-new').addEventListener('click', () => { $('#ns-newconfirm').hidden = false; $('#ns-newconfirm').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); $('#ns-newyes').focus({ preventScroll: true }); });
  $('#ns-newyes').addEventListener('click', newNumber);
  $('#ns-newno').addEventListener('click', () => { $('#ns-newconfirm').hidden = true; });
  $('#protectdo').addEventListener('click', openNumSheet);
  $('#protectlater').addEventListener('click', () => { store.set('cher-protectlater', '1'); renderSafety(); });
  $('#numrowsettings').addEventListener('click', () => { closeSheets(); openNumSheet(); });
  // iPhone without the Home Screen icon: Safari erases a site's saved data after about a week away.
  $('#iostip').hidden = !(IOS && !STANDALONE && !NATIVE) || store.get('cher-iostip') === '1';
  $('#iostipok').addEventListener('click', () => { store.set('cher-iostip', '1'); $('#iostip').hidden = true; });
  // Opened from a "move my number" code.
  (() => {
    const m = location.hash.match(/^#restore=([0-9A-Za-z-]{20,30})$/); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const go = () => { openNumSheet(); $('#ns-restore').hidden = false; $('#ns-codein').value = m[1]; restoreWithCode(m[1]); };
    const wait = setInterval(() => { if (myNum || !NUM_OK()) { clearInterval(wait); go(); } }, 300);
    setTimeout(() => clearInterval(wait), 15000);
  })();
  if (store.get('cher-restored') === '1') { store.set('cher-restored', ''); setTimeout(() => note(T('Your number {0} and your contacts are back on this phone.', fmtNum(myNum))), 800); if (isSafe()) setTimeout(bkSave, 3000); }
  renderSafety();
  window.__cherSafety = () => ({ bk: bk && { pk: !!bk.pk, code: !!bk.code }, num: myNum, contacts: contacts.length });

  // ---------- about a person: safety code, report, block ----------
  let personL = null;
  async function safetyCode(L) {
    try {
      const pc = L.conn && L.conn.peerConnection; if (!pc) return '';
      const fp = d => ((d && d.sdp || '').match(/a=fingerprint:sha-256 ([0-9A-F:]+)/i) || [])[1] || '';
      const a = fp(pc.localDescription), b = fp(pc.remoteDescription);
      if (!a || !b) return '';
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode([a.toUpperCase(), b.toUpperCase()].sort().join('|'))));
      let n = ''; for (let i = 0; i < 6; i++) n += String(((h[2 * i] << 8) | h[2 * i + 1]) % 100).padStart(2, '0');
      return n.match(/.{3}/g).join(' ');
    } catch (_) { return ''; }
  }
  async function openPerson(L) {
    if (!L || !L.member) return;
    personL = L;
    $('#ps-h').textContent = nameOf(L);
    $('#pscode').textContent = '··· ··· ··· ···';
    renderPersonNum(L);
    $('#personsheet').hidden = false; $('#psclose').focus();
    const code = await safetyCode(L);
    if (personL === L) $('#pscode').textContent = code || T('Not available for this connection');
  }
  function blockPerson(L, why) {
    if (!L) return;
    if (L.dk) { blocked.add(L.dk); saveBlocked(); }
    if (L.numOk) blockNumber(L.num); else syncNumber();
    const name = nameOf(L);
    sendTo(L, { t: 'bye' });
    if (L.conn) L.conn._bye = true;
    removeLink(L, why || T('You blocked {0}. They can no longer connect to you.', name));
  }
  $('#psclose').addEventListener('click', closeSheets);
  $('#personsheet').addEventListener('click', e => { if (e.target.id === 'personsheet') closeSheets(); });
  $('#psblock').addEventListener('click', () => { const L = personL; closeSheets(); blockPerson(L); });
  $('#psreport').addEventListener('click', () => {
    const L = personL; if (!L) return;
    $('#personsheet').hidden = true;
    $('#rp-h').textContent = T('Report {0}', nameOf(L));
    $('#rpnote').value = ''; $('#rpmsgs').checked = false; $('#rpblock').checked = true;
    $('#reportsheet').hidden = false; $('#rpclose').focus();
  });
  $('#rpclose').addEventListener('click', closeSheets);
  $('#reportsheet').addEventListener('click', e => { if (e.target.id === 'reportsheet') closeSheets(); });
  $('#rpsend').addEventListener('click', async () => {
    const L = personL; if (!L) return;
    const reason = (document.querySelector('input[name="rpreason"]:checked') || {}).value || 'other';
    const messages = $('#rpmsgs').checked
      ? [...msgs.querySelectorAll('li.msg.them[data-from]')].filter(li => li.dataset.from === L.id).slice(-20).map(li => (li._orig || (li._body ? li._body.textContent : li.textContent) || '').trim())
      : [];
    const body = JSON.stringify({ reason, note: $('#rpnote').value.trim(), dk: L.dk || '', name: nameOf(L), reporter: DEVICE_KEY, messages });
    const btn = $('#rpsend'); btn.disabled = true;
    let ok = false;
    try { const r = await fetch((CFG.SITE_URL || location.origin).replace(/\/+$/, '') + '/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); ok = r.ok; } catch (_) {}
    btn.disabled = false;
    if (!ok) { note(T("Couldn't send the report. Check the connection and try again."), 'warn'); return; }
    closeSheets();
    if ($('#rpblock').checked) blockPerson(L, T('Thanks. Your report was sent and {0} is blocked.', nameOf(L)));
    else note(T('Thanks. Your report was sent.'));
  });
  // Tap someone's name or picture to see their safety code, or to report or block them.
  $('#stage').addEventListener('click', e => { if (e.target.closest('.who')) openPerson(members()[0]); });
  $('#tiles').addEventListener('click', e => { const t = e.target.closest('.tile'); if (t && !t.classList.contains('me')) openPerson(links.get(t.dataset.id)); });
  msgs.addEventListener('click', e => { const a = e.target.closest('.mav'); if (a) { e.stopPropagation(); openPerson(links.get(a.parentElement.dataset.from)); } });

  // Show or hide features as the owner switches them on and off (checked at start and every minute).
  function applyFlags() {
    const m = $('#maint'); m.textContent = flags.maintenance || ''; m.hidden = !flags.maintenance;
    $('#drop').hidden = !flags.files;
    if (vid && !flags.video) endVideo(true, '');
    if (act && act.host && !actOk()) endActive();
    renderActCard(); if (typeof renderNumber === 'function') renderNumber();
    if (talk && !flags.walkie) stopTalk();
    setComposerMode(); setTalkUI(); updateAddPeople(); renderVideo();
    $('#listhead') && updateHistory();
  }
  applyFlags(); loadFlags(); loadCtrlKey();
  window.__cherReloadFlags = loadFlags;   // used by automated tests
  setInterval(loadFlags, 60000);

  renderMe();
  function notifyNew() {
    if (!document.hidden) return;
    unread++; document.title = '(' + unread + ') ' + BASE_TITLE;
  }

  $('#composer').addEventListener('submit', e => { e.preventDefault(); if (rec) stopRecording(true); else sendMessage(); });
  // On a computer: a QR code beside the app, to open Telegrf on a phone.
  try {
    const dq = document.getElementById('deskqr');
    if (dq && typeof QRCode !== 'undefined' && matchMedia('(min-width:1180px)').matches) {
      const site = /^https?:/.test(location.protocol) ? location.origin + '/' : 'https://telegrf.com/';
      new QRCode(dq, { text: site, width: 168, height: 168, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    }
  } catch (_) {}
  // The Android and iPhone buttons beside the QR code say how to get Telegrf on each.
  { const hint = document.getElementById('dkhint'), HINT = {
      android: T('On Android: scan the code with your camera and open Telegrf in Chrome.'),
      iphone: T('On iPhone: scan the code with your camera, then tap Share and "Add to Home Screen".') };
    document.querySelectorAll('.dkstore').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('.dkstore').forEach(x => x.classList.toggle('on', x === b)); if (hint) hint.textContent = HINT[b.dataset.os];
    })); }
  // The live reactions picker: the sparkle button in the message box.
  if (LIVE) {
    const tray = $('#livetray');
    const head = txt => { const h = document.createElement('div'); h.className = 'livehead'; h.textContent = T(txt); tray.append(h); };
    // Signals first, so Stop is always right there without scrolling.
    const all = Object.entries(LIVE.KINDS), GN = { reactions: 'Reactions', hype: 'Hype', petty: 'Petty', love: 'Love', party: 'Party', mood: 'Weather & mood', nature: 'Nature' };
    const groups = [['Signals', all.filter(([, K]) => K.signal)], ...(LIVE.GROUPS || []).map(gp => [GN[gp] || gp, all.filter(([, K]) => !K.signal && K.grp === gp)]), ['More', all.filter(([, K]) => !K.signal && !(LIVE.GROUPS || []).includes(K.grp))]];
    const order = []; for (const [name, list] of groups) if (list.length) { order.push([null, name]); order.push(...list); }
    for (const [k, K] of order) {
      if (k === null) { head(K); continue; }
      const b = document.createElement('button'); if (K.signal) b.dataset.sig = 1; b.type = 'button'; b.className = 'livepick'; b.dataset.live = k;
      const e = document.createElement('span'); e.className = 'le'; if (K.svg) e.innerHTML = K.svg; else e.textContent = K.emoji;   // svg: our own fixed drawing
      const n = document.createElement('span'); n.textContent = T(K.name);
      b.append(e, n); b.addEventListener('click', ev => { ev.stopPropagation(); if (sendLive(k)) { b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent'); } }); tray.append(b);
    }
    // The box sits just above the message area and scrolls if there isn't room for all of it.
    // The box stays open so several can be sent in a row; Done, the sparkle button, a tap outside or Esc closes it.
    const done = document.createElement('button'); done.type = 'button'; done.className = 'livedone'; done.textContent = T('Done');
    done.addEventListener('click', ev => { ev.stopPropagation(); showTray(false); });
    $('#session').append(tray, done);   // a layer of the call screen itself, so nothing can squeeze or clip it
    // v119: laptops with a touchpad. Group buttons above the box jump straight to a group (shown only with a mouse or
    // touchpad; phones swipe), and the arrow keys move between reactions.
    const jump = document.createElement('div'); jump.className = 'livejump'; jump.hidden = true; jump.setAttribute('role', 'group'); jump.setAttribute('aria-label', T('Live reactions'));
    const heads = [...tray.querySelectorAll('.livehead')];
    heads.forEach(h => { const j = document.createElement('button'); j.type = 'button'; j.textContent = h.textContent;
      j.addEventListener('click', ev => { ev.stopPropagation(); pinned = heads.indexOf(h); pinT = Date.now(); tray.scrollTo({ top: Math.max(0, h.offsetTop - 6), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const f = h.nextElementSibling; if (f && f.focus && ev.detail === 0) f.focus({ preventScroll: true }); });
      jump.append(j); });
    let pinned = -1, pinT = 0; const jumpMark = () => { const y = tray.scrollTop + 10; let i = 0; heads.forEach((h, k) => { if (h.offsetTop - 6 <= y) i = k; }); if (pinned >= 0 && Date.now() - pinT < 1200) i = pinned; [...jump.children].forEach((j, k) => j.classList.toggle('on', k === i)); };
    tray.addEventListener('scroll', jumpMark, { passive: true });
    const placeJump = () => { if (tray.hidden) return; const r = tray.getBoundingClientRect(), pr = $('#session').getBoundingClientRect(); jump.style.bottom = Math.round(pr.bottom - r.top + 6) + 'px'; };
    window.addEventListener('resize', () => requestAnimationFrame(placeJump));
    $('#session').append(jump);
    tray.addEventListener('keydown', e => {
      const picks = [...tray.querySelectorAll('.livepick')], i = picks.indexOf(document.activeElement); if (i < 0) return;
      const cols = Math.max(1, getComputedStyle(tray).gridTemplateColumns.split(' ').length), rtl = document.dir === 'rtl';
      const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: cols, ArrowUp: -cols, Home: -1e9, End: 1e9, PageDown: cols * 3, PageUp: -cols * 3 }[e.key];
      if (step == null) return; e.preventDefault();
      const n = picks[Math.min(picks.length - 1, Math.max(0, i + step))]; n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest' });
    });
    const showTray = (on, kb) => { tray.hidden = !on; jump.hidden = !on; document.body.classList.toggle('traying', on);
      if (on) { tray.scrollTop = 0; requestAnimationFrame(() => { placeJump(); jumpMark(); }); if (kb) { const f = tray.querySelector('.livepick'); if (f) f.focus({ preventScroll: true }); } } };
    $('#livebtn').addEventListener('click', e => { e.stopPropagation(); unlockAudio(); showTray(tray.hidden && chatReady(), e.detail === 0); });
    document.addEventListener('click', e => { if (!tray.hidden && !tray.contains(e.target) && !jump.contains(e.target)) showTray(false); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') showTray(false); });
  } else $('#livebtn').hidden = true;
  box.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMessage(); }
  });
  box.addEventListener('input', () => {
    grow(); setComposerMode();
    const now = Date.now();
    if (box.value.trim() && chatReady() && now - lastTypingSent > 2500) { lastTypingSent = now; sendAll({ t: 'typing' }); }
  });
  const keepComposerVisible = () => {
    if (document.activeElement !== box) return;
    setTimeout(() => $('#composer').scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 250);
  };
  box.addEventListener('focus', keepComposerVisible);
  box.addEventListener('focus', () => openChat());
  box.addEventListener('blur', () => { clearTimeout(chatTimer); chatTimer = setTimeout(closeChatSoon, 5000); });
  if (window.visualViewport) visualViewport.addEventListener('resize', keepComposerVisible);
  // The paperclip in the chat: photos show right in the conversation for everyone; anything else goes to the
  // file list (with the choose-who sheet in a group).
  $('#attach').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    const photos = [], others = [];
    for (const f of files) {
      const p = flags.photos && /^image\//.test(f.type) && !/svg/.test(f.type) ? await chatPhoto(f) : null;
      if (!p && !flags.files) continue;
      if (p) photos.push(p); else others.push(fromFile(f));
    }
    if (photos.length) enqueue(photos);
    if (others.length) chooseRecipients(others);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && unread) { unread = 0; document.title = BASE_TITLE; }
  });


  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) chooseRecipients([...e.dataTransfer.files].map(fromFile)); });

  if (!NATIVE) window.addEventListener('beforeunload', e => { if (anyBusy()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (anyBusy()) awake(true);
    if (peer && !peer.open) { retryDelay = 1500; reconnectNow(); }
  });
  window.addEventListener('online', () => { if (peer && !peer.open) { retryDelay = 1500; reconnectNow(); } });
  setInterval(() => { fetchIce(); }, 6 * 3600 * 1000);

  async function boot() {
    setupInstall();
    if (NATIVE) {
      try { const r = await nat('getDeviceName'); if (r && r.name) deviceName = r.name; } catch (_) {}
      try { cap.addListener('CherNative', 'shared', d => takeShared(d && d.files)); } catch (_) {}
      // Answer or Decline tapped on the call alert
      try { cap.addListener('CherNative', 'call', d => {
        const a = d && d.action; askAlertOn = false;
        if (d && d.ring) { let p = null; try { p = JSON.parse(d.ring); } catch (_) {} if (p) { if (a === 'answer') answerRing(p); else if (a === 'decline') ringOff(p.token, false); else if (a === 'ringoff') ringOff(p.token, true); else showRing(p); } return; }   // a ring while Telegrf was closed
        if (!asking) return; if (a === 'answer') answerAsk(true); else if (a === 'decline') answerAsk(false);
      }); } catch (_) {}
      // Opened by tapping a ring while Telegrf was closed
      try { const lr = await nat('getLaunchRing'); if (lr && lr.ring) { const p = JSON.parse(lr.ring); if (lr.action === 'answer') pendingAnswer = p; else setTimeout(() => showRing(p), 800); } } catch (_) {}
      try { const r = await nat('getShared'); takeShared(r && r.files); } catch (_) {}
    }
    if (SCAN_REQ) { scannerLink(SCAN_REQ[1], SCAN_REQ[2]); return; }
    await ageGate();
    await modeGate();
    if (NATIVE) { nat('notifyPermission').catch(() => {}); setTimeout(checkNativeRing, 2500); }
    startPeer();
  }
  // Telegrf is for adults (Terms, section 2). Asked once, on this device; the date of birth is not saved or sent anywhere.
  // Personal or Business: asked once, after the age check. Business adds its own tools; Personal stays simpler.
  const MODE = () => store.get('cher-mode') === 'business' ? 'business' : 'personal';
  function applyMode() { document.body.classList.toggle('biz', MODE() === 'business'); const s = $('#pref-mode'); if (s) s.value = MODE(); }
  function modeGate() {
    applyMode();
    if (store.get('cher-mode') || window.__cherSkipAge) return Promise.resolve();
    const gate = $('#modegate'); gate.hidden = false;
    return new Promise(res => gate.querySelectorAll('.modepick').forEach(b => b.addEventListener('click', () => {
      store.set('cher-mode', b.dataset.mode); applyMode(); gate.hidden = true; res();
    })));
  }
  $('#pref-mode').addEventListener('change', e => { store.set('cher-mode', e.target.value === 'business' ? 'business' : 'personal'); applyMode(); });
  function ageGate() {
    if (store.get('cher-age') === 'ok' || window.__cherSkipAge) return Promise.resolve();
    const gate = $('#agegate'); gate.hidden = false;
    $('#age-h').textContent = T('Welcome to Telegrf'); $('#agetext').textContent = T('Telegrf is for adults. Enter your date of birth to continue.');
    $('#agego').textContent = T('Continue'); $('#ageno-h').textContent = T('Sorry'); $('#agenotext').textContent = T('Telegrf is only for people 18 and older.');
    if (store.get('cher-age') === 'no') { $('#ageask').hidden = true; $('#ageno').hidden = false; return new Promise(() => {}); }
    const m = $('#age-m'), d = $('#age-d'), y = $('#age-y'), go = $('#agego');
    const opt = (sel, v, label) => { const o = document.createElement('option'); o.value = v; o.textContent = label; sel.append(o); };
    let months = []; try { const f = new Intl.DateTimeFormat(document.documentElement.lang || undefined, { month: 'long' }); months = Array.from({ length: 12 }, (_, i) => f.format(new Date(2000, i, 1))); } catch (_) { months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; }
    opt(m, '', T('Month')); months.forEach((n, i) => opt(m, i + 1, n));
    opt(d, '', T('Day')); for (let i = 1; i <= 31; i++) opt(d, i, i);
    const now = new Date(); opt(y, '', T('Year')); for (let i = now.getFullYear(); i >= now.getFullYear() - 100; i--) opt(y, i, i);
    const ready = () => { go.disabled = !(m.value && d.value && y.value); };
    [m, d, y].forEach(s => s.addEventListener('change', ready));
    return new Promise(res => go.addEventListener('click', () => {
      const yy = +y.value, mm = +m.value, dd = +d.value; if (!yy || !mm || !dd) return;
      let age = now.getFullYear() - yy; if (now.getMonth() + 1 < mm || (now.getMonth() + 1 === mm && now.getDate() < dd)) age--;
      if (age >= 18) { store.set('cher-age', 'ok'); gate.hidden = true; res(); }
      else { store.set('cher-age', 'no'); $('#ageask').hidden = true; $('#ageno').hidden = false; }
    }));
  }
  boot();
})();
