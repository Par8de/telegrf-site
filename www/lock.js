/* Telegrf app lock (optional, off unless the person turns it on in Settings).
   With the lock on, contacts, the Telegrf number and its key, block lists, backup details, name and photo are kept
   encrypted on this device with a key that only the lock code (or Face ID / fingerprint) can open. Nothing about
   the code is sent anywhere. This script runs before the app; the app starts only once Telegrf is unlocked. */
(() => {
  'use strict';
  const LS = window.localStorage;
  const rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem, rawDel = Storage.prototype.removeItem;
  const lget = k => { try { return rawGet.call(LS, k); } catch (_) { return null; } };
  const lset = (k, v) => { try { rawSet.call(LS, k, v); } catch (_) {} };
  const ldel = k => { try { rawDel.call(LS, k); } catch (_) {} };
  // The private parts of Telegrf on this device.
  const SECRET = ['cher-contacts', 'cher-num', 'cher-numkey', 'cher-blocknums', 'cher-blocked', 'cher-bk', 'cher-restored', 'cher-name', 'cher-photo', 'cher-rooms', 'cher-pay'];
  const CFG = 'cher-lock', VAULT = 'cher-vault', FAILS = 'cher-lockfail';
  const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const nat = (m, o) => window.Capacitor.nativePromise('CherNative', m, o || {});

  // words, in the app's language
  const STR = window.CHER_STRINGS || {};
  const lang = (() => { const s = lget('cher-lang'); if (s && STR[s]) return s; for (const l of navigator.languages || [navigator.language || 'en']) { const b = String(l).split('-')[0]; if (STR[b]) return b; } return 'en'; })();
  const T = (s, ...a) => ((STR[lang] || {})[s] || s).replace(/\{(\d)\}/g, (_, i) => a[i] != null ? a[i] : '');

  // ---------- crypto ----------
  const te = new TextEncoder(), td = new TextDecoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const ITER = 310000;
  async function pinKey(pin, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode('telegrf-lock|' + pin), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const aes = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(key, bytes) { const iv = rnd(12); return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))) }; }
  async function unseal(key, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.ct))); }
  const prfSalt = () => crypto.subtle.digest('SHA-256', te.encode('telegrf-lock-prf-v1'));
  async function prfWrapKey(secret) {
    const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('telegrf-lock'), info: te.encode('passkey unlock') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  let cfg = null; try { cfg = JSON.parse(lget(CFG) || 'null'); } catch (_) { cfg = null; }
  let dataKey = null, mem = null, saveTimer = null;

  // While the lock is on, the private items live here (in memory) and are saved encrypted.
  function installVault(values) {
    mem = new Map(Object.entries(values || {}));
    Storage.prototype.getItem = function (k) { if (this === LS && mem && SECRET.includes(k)) return mem.has(k) ? mem.get(k) : null; return rawGet.call(this, k); };
    Storage.prototype.setItem = function (k, v) { if (this === LS && mem && SECRET.includes(k)) { mem.set(k, String(v)); saveSoon(); return; } return rawSet.call(this, k, v); };
    Storage.prototype.removeItem = function (k) { if (this === LS && mem && SECRET.includes(k)) { mem.delete(k); saveSoon(); return; } return rawDel.call(this, k); };
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(saveVault, 250); }
  async function saveVault() {
    if (!dataKey || !mem) return;
    const box = await seal(dataKey, te.encode(JSON.stringify(Object.fromEntries(mem))));
    lset(VAULT, JSON.stringify(box));
  }
  window.addEventListener('pagehide', () => { if (saveTimer) { clearTimeout(saveTimer); saveVault(); } });

  async function openWithKey(raw) {
    dataKey = await aes(raw);
    let values = {};
    const v = lget(VAULT);
    if (v) values = JSON.parse(td.decode(await unseal(dataKey, JSON.parse(v))));
    return values;
  }

  // ---------- the lock screen ----------
  let answerAfter = false;   // Answer was tapped on the call banner: answer once unlocked
  let scr = null, mode = 'unlock', entry = '', first = '', onDone = null, onCancel = null, busy = false, callBanner = null;
  function build() {
    if (scr) return scr;
    scr = document.createElement('div'); scr.className = 'lockscr'; scr.id = 'lockscr'; scr.hidden = true;
    scr.setAttribute('role', 'dialog'); scr.setAttribute('aria-modal', 'true');
    scr.innerHTML = `<div class="lockcard"><img src="icons/icon-192.png" alt="" width="56" height="56">
      <h1 class="lockh"></h1><p class="lockp"></p><div class="lockdots" aria-hidden="true"></div><p class="lockmsg" role="status"></p>
      <div class="lockpad"></div><div class="lockfoot"><button type="button" class="lockcancel"></button><button type="button" class="lockforgot"></button></div></div>
      <div class="lockcall" hidden><span class="lcname"></span><button type="button" class="lcno"></button><button type="button" class="lcyes"></button></div>`;
    const pad = scr.querySelector('.lockpad');
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del']) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k;
      if (k === 'del') { b.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 5h11v14H9l-6-7Z M13 9l5 6M18 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>'; b.setAttribute('aria-label', T('Delete')); }
      else if (k === 'bio') { b.className = 'lockbio'; b.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M7 4.5A9 9 0 0 1 20 9M4 9a9 9 0 0 1 1.5-3M5 13v-1a7 7 0 0 1 14 0v2M8 19.5A12 12 0 0 0 9 12a3 3 0 0 1 6 0c0 3-.5 5.5-1.5 7.5M12 12c0 4-1 6.5-2.5 8.5M17 15.5c-.2 1.5-.6 3-1.2 4.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'; b.setAttribute('aria-label', T('Use Face ID or fingerprint')); }
      else b.textContent = k;
      b.addEventListener('click', () => press(b.dataset.k)); pad.append(b);   // read at tap time: the delete key turns into OK
    }
    scr.querySelector('.lockcancel').addEventListener('click', () => { const c = onCancel; answerAfter = false; hide(); if (c) c(); });
    scr.querySelector('.lockforgot').addEventListener('click', forgot);
    scr.querySelector('.lcno').addEventListener('click', () => { const b = document.getElementById('askno'); if (b) b.click(); });
    scr.querySelector('.lcyes').addEventListener('click', () => { answerAfter = true; scr.querySelector('.lockmsg').textContent = T('Unlock to answer.'); });
    document.addEventListener('keydown', e => { if (scr.hidden) return; if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); });
    document.body.append(scr);
    return scr;
  }
  function render() {
    const s = build();
    const n = Math.max(4, Math.min(6, mode === 'unlock' || mode === 'check' ? (cfg && cfg.len) || 4 : 6));
    s.querySelector('.lockh').textContent = mode === 'set' ? T('Choose a lock code') : mode === 'confirm' ? T('Enter it again') : T('Enter your lock code');
    s.querySelector('.lockp').textContent = mode === 'set' ? T('4 to 6 numbers. You will need it every time you open Telegrf.') : mode === 'confirm' ? '' : mode === 'check' ? T('To change App lock') : '';
    const dots = s.querySelector('.lockdots'); dots.textContent = '';
    const shown = mode === 'set' || mode === 'confirm' ? Math.max(4, entry.length) : n;
    for (let i = 0; i < shown; i++) { const d = document.createElement('span'); if (i < entry.length) d.className = 'on'; dots.append(d); }
    const canBio = !!(cfg && cfg.bio) && (mode === 'unlock' || mode === 'check');
    s.querySelector('.lockbio').style.visibility = canBio ? 'visible' : 'hidden';
    s.querySelector('.lockcancel').textContent = T('Cancel'); s.querySelector('.lockcancel').hidden = !onCancel;
    s.querySelector('.lockforgot').textContent = T('Forgot code?'); s.querySelector('.lockforgot').hidden = mode !== 'unlock';
    // set/confirm: a "done" key appears once 4+ numbers are in
    const del = s.querySelector('.lockpad button:last-child');
    if ((mode === 'set' || mode === 'confirm') && entry.length >= 4) { del.dataset.k = 'ok'; del.innerHTML = '<span class="lockok">' + T('OK') + '</span>'; del.setAttribute('aria-label', T('OK')); }
    else if (del.dataset.k !== 'del') { del.dataset.k = 'del'; del.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 5h11v14H9l-6-7Z M13 9l5 6M18 9l-5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>'; del.setAttribute('aria-label', T('Delete')); }
    syncCall();
  }
  const msg = t => { build().querySelector('.lockmsg').textContent = t || ''; };
  function show(m, done, cancel) { mode = m; entry = ''; first = ''; onDone = done; onCancel = cancel || null; build().hidden = false; msg(''); render(); document.documentElement.classList.add('locked'); }
  function hide() {
    if (answerAfter) { answerAfter = false; setTimeout(() => { const a = document.getElementById('asksheet'), y = document.getElementById('askyes'); if (a && !a.hidden && y) y.click(); }, 0); }
    if (scr) scr.hidden = true; onDone = null; onCancel = null; entry = ''; document.documentElement.classList.remove('locked'); }
  function shake() { const c = scr.querySelector('.lockdots'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); try { navigator.vibrate && navigator.vibrate(80); } catch (_) {} }

  function waitLeft() { try { const f = JSON.parse(lget(FAILS) || '{}'); return Math.max(0, (f.until || 0) - Date.now()); } catch (_) { return 0; } }
  function noteFail() {
    let f = {}; try { f = JSON.parse(lget(FAILS) || '{}'); } catch (_) {}
    f.n = (f.n || 0) + 1;
    // after 5 wrong codes, wait 30 s, then 1, 5, 15 and 60 minutes
    const waits = [30, 60, 300, 900, 3600];
    if (f.n >= 5) f.until = Date.now() + waits[Math.min(waits.length - 1, f.n - 5)] * 1000;
    lset(FAILS, JSON.stringify(f));
  }
  function waitMsg() { const s = Math.ceil(waitLeft() / 1000); return s > 90 ? T('Too many wrong codes. Try again in {0} minutes.', Math.ceil(s / 60)) : T('Too many wrong codes. Try again in {0} seconds.', s); }

  async function press(k) {
    if (busy || !scr || scr.hidden) return;
    if (k === 'bio') { tryBio(); return; }
    if (k === 'del') { entry = entry.slice(0, -1); msg(''); render(); return; }
    if (k === 'ok') { submit(); return; }
    if (waitLeft() > 0 && (mode === 'unlock' || mode === 'check')) { msg(waitMsg()); return; }
    const max = mode === 'unlock' || mode === 'check' ? (cfg && cfg.len) || 4 : 6;
    if (entry.length >= max) return;
    entry += k; render();
    if ((mode === 'unlock' || mode === 'check') && entry.length === max) submit();
    else if ((mode === 'set' || mode === 'confirm') && entry.length === 6) submit();
  }
  async function submit() {
    if (mode === 'set') { if (entry.length < 4) return; first = entry; entry = ''; mode = 'confirm'; msg(''); render(); return; }
    if (mode === 'confirm') {
      if (entry !== first) { shake(); msg(T("The codes didn't match. Try again.")); mode = 'set'; entry = ''; first = ''; render(); return; }
      const done = onDone, pin = entry; hide(); if (done) done(pin); return;
    }
    // unlock / check
    busy = true; msg(T('Checking…'));
    const pin = entry;
    let raw = null;
    try { raw = await unseal(await pinKey(pin, unb64(cfg.salt), cfg.iter || ITER), cfg.wrap); } catch (_) { raw = null; }
    busy = false;
    if (!raw) { noteFail(); shake(); entry = ''; render(); msg(waitLeft() > 0 ? waitMsg() : T('Wrong code. Try again.')); return; }
    ldel(FAILS);
    const done = onDone; hide(); if (done) done(raw, pin);
  }
  async function tryBio() {
    if (!cfg || !cfg.bio || busy) return;
    busy = true; msg('');
    let raw = null;
    try {
      if (cfg.bio.type === 'native') {
        const r = await nat('bioOpen', { iv: cfg.bio.box.iv, ct: cfg.bio.box.ct, title: T('Unlock Telegrf'), cancel: T('Use code') });
        raw = r && r.data ? unb64(r.data) : null;
      } else {
        const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: unb64(cfg.bio.id) }],
          userVerification: 'required', extensions: { prf: { eval: { first: await prfSalt() } } } } });
        const ext = a.getClientExtensionResults(); const sec = ext.prf && ext.prf.results && ext.prf.results.first;
        if (sec) raw = await unseal(await prfWrapKey(sec), cfg.bio.box);
      }
    } catch (e) { raw = null; if (e && /invalid/i.test(String(e.message || e))) { cfg.bio = null; saveCfg(); render(); msg(T('Face ID or fingerprint changed on this phone. Use your code.')); } }
    busy = false;
    if (!raw) return;
    ldel(FAILS);
    const done = onDone; hide(); if (done) done(raw, null);
  }
  function forgot() {
    if (!confirm(T("Without the code, Telegrf can't open your contacts or number on this phone.\n\nErase Telegrf on this phone and start fresh? If you protected your number with a passkey or backup code, you can restore it after."))) return;
    try { LS.clear(); } catch (_) {}
    try { indexedDB.databases && indexedDB.databases().then(ds => ds.forEach(d => d.name && indexedDB.deleteDatabase(d.name))); } catch (_) {}
    setTimeout(() => location.reload(), 300);
  }

  // A call coming in while locked: show who it is, and let them decline; answering needs the code.
  function syncCall() {
    if (!scr) return;
    const ask = document.getElementById('asksheet'), box = scr.querySelector('.lockcall');
    const on = !!(ask && !ask.hidden) && mode === 'unlock';
    box.hidden = !on;
    if (on) { scr.querySelector('.lcname').textContent = (document.getElementById('askh') || {}).textContent || T('Someone is calling'); scr.querySelector('.lcno').textContent = T('Decline'); scr.querySelector('.lcyes').textContent = T('Answer'); }
  }
  function watchCalls() {
    const ask = document.getElementById('asksheet'); if (!ask || callBanner) return;
    callBanner = new MutationObserver(syncCall); callBanner.observe(ask, { attributes: true, attributeFilter: ['hidden'] });
  }

  function saveCfg() { if (cfg) lset(CFG, JSON.stringify(cfg)); else ldel(CFG); }

  // ---------- start up ----------
  let appStarted = false;
  function startApp() {
    if (appStarted) return; appStarted = true;
    const s = document.createElement('script'); s.src = 'app.js'; s.onload = () => { watchCalls(); }; document.body.append(s);
  }
  // Lock again after being away (but never in the middle of a call).
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (!cfg || !dataKey) return;
    if (document.hidden) { hiddenAt = Date.now(); return; }
    const after = cfg.after == null ? 0 : cfg.after;
    if (after < 0 || !hiddenAt || Date.now() - hiddenAt < after * 1000) return;
    if (document.body.classList.contains('live')) return;
    API.lockNow();
  });

  const API = window.TelegrfLock = {
    get on() { return !!cfg; },
    get locked() { return !!(scr && !scr.hidden && mode === 'unlock'); },
    get bio() { return !!(cfg && cfg.bio); },
    get after() { return cfg ? (cfg.after == null ? 0 : cfg.after) : 0; },
    lockNow() { if (!cfg) return; show('unlock', () => {}); },
    // run fn now if unlocked, or once the person unlocks
    whenUnlocked(fn) { if (!API.locked) { fn(); return; } const prev = onDone; onDone = (...a) => { if (prev) prev(...a); fn(); }; },
    // turn the lock on: asks for a new code twice
    enable() {
      return new Promise(res => show('set', async pin => {
        const raw = rnd(32), salt = rnd(16);
        const wrap = await seal(await pinKey(pin, salt, ITER), raw);
        const values = {}; for (const k of SECRET) { const v = lget(k); if (v != null) values[k] = v; }
        dataKey = await aes(raw); installVault(values); await saveVault();
        for (const k of SECRET) ldel(k);   // the plain copies are gone; only the locked copy is kept
        cfg = { v: 1, salt: b64(salt), iter: ITER, wrap, len: pin.length, after: 60, bio: null }; saveCfg();
        res(true);
      }, () => res(false)));
    },
    // ask for the code (or fingerprint), then: 'off' turns the lock off, 'code' sets a new code
    change(what) {
      return new Promise(res => show('check', async (raw) => {
        if (what === 'off') {
          for (const [k, v] of mem || []) lset(k, v);
          Storage.prototype.getItem = rawGet; Storage.prototype.setItem = rawSet; Storage.prototype.removeItem = rawDel;
          mem = null; dataKey = null; cfg = null; saveCfg(); ldel(VAULT); res(true); return;
        }
        if (what === 'code') {
          show('set', async pin => {
            const salt = rnd(16); cfg.salt = b64(salt); cfg.iter = ITER; cfg.wrap = await seal(await pinKey(pin, salt, ITER), raw); cfg.len = pin.length; saveCfg(); res(true);
          }, () => res(false));
          return;
        }
        res(raw);
      }, () => res(false)));
    },
    setAfter(sec) { if (cfg) { cfg.after = sec; saveCfg(); } },
    async bioAvailable() {
      if (NATIVE) { try { const r = await nat('bioAvailable'); return !!(r && r.ok); } catch (_) { return false; } }
      try { return !!(window.PublicKeyCredential && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (_) { return false; }
    },
    // turn Face ID / fingerprint unlocking on (asks for the code first) or off
    async setBio(on) {
      if (!cfg) return false;
      if (!on) { cfg.bio = null; saveCfg(); return true; }
      const raw = await API.change('get'); if (!raw) return false;
      try {
        if (NATIVE) {
          const r = await nat('bioSeal', { data: b64(raw), title: T('Use fingerprint for Telegrf'), cancel: T('Cancel') });
          if (!r || !r.ct) return false;
          cfg.bio = { type: 'native', box: { iv: r.iv, ct: r.ct } };
        } else {
          const salt = await prfSalt();
          const cred = await navigator.credentials.create({ publicKey: {
            rp: { name: 'Telegrf', id: location.hostname }, user: { id: rnd(16), name: 'Telegrf lock', displayName: 'Telegrf app lock' },
            challenge: rnd(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
            extensions: { prf: { eval: { first: salt } } } } });
          let ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
          if (!ext.prf || ext.prf.enabled === false) return 'unsupported';
          let sec = ext.prf.results && ext.prf.results.first;
          if (!sec) {
            const a = await navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: cred.rawId }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
            ext = a.getClientExtensionResults(); sec = ext.prf && ext.prf.results && ext.prf.results.first;
          }
          if (!sec) return 'unsupported';
          cfg.bio = { type: 'webauthn', id: b64(new Uint8Array(cred.rawId)), box: await seal(await prfWrapKey(sec), raw) };
        }
        saveCfg(); return true;
      } catch (_) { return false; }
    }
  };

  // Locked: ask for the code before anything else starts.
  if (cfg) {
    const go = () => {
      show('unlock', async raw => {
        try { installVault(await openWithKey(raw)); } catch (_) { msg(T("Couldn't open your data. Try again.")); return; }
        startApp();
      });
      if (cfg.bio) setTimeout(tryBio, 350);
    };
    if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
  } else startApp();
})();
