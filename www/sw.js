// Telegrf service worker: lets the website install like an app and open without a connection to the site.
// Always tries the network first so updates show up right away.
const CACHE = 'cher-v124';
const SHELL = ['./', 'index.html', 'app.css', 'i18n.js', 'fx.js', 'live.js', 'games.js', 'offline.js', 'broadcast.js', 'player.js', 'lock.js', 'app.js', 'config.js', 'icons/icon.svg', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && /^cher-v[\d.]+$/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.startsWith('/tr/')) return;   // language packs: saved by the translator itself
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});

// Rings: a phone whose app is closed is told someone is calling. Tapping the notification opens Telegrf and calls back.
async function ringWords() {
  try { const r = await caches.match('/__cher-ui'); if (r) return await r.json(); } catch (_) {}
  return { calling: '{0} is calling', tap: 'Tap to answer', answer: 'Answer', decline: 'Decline', someone: 'Someone', missed: 'Missed call from {0}' };
}
// Calls already answered, declined or ended here: their repeat chimes are ignored.
async function doneRings() { try { const r = await caches.match('/__cher-done'); return r ? await r.json() : []; } catch (_) { return []; } }
async function markDone(token) {
  try { const a = (await doneRings()).filter(t => t !== token).concat(token).slice(-30); const c = await caches.open('cher-ui'); await c.put('/__cher-done', new Response(JSON.stringify(a), { headers: { 'Content-Type': 'application/json' } })); } catch (_) {}
}
self.addEventListener('push', e => {
  let p = {}; try { p = e.data ? e.data.json() : {}; } catch (_) {}
  if (p.t === 'ringoff') {   // the caller hung up: stop ringing and leave a missed-call note
    e.waitUntil((async () => {
      const w = await ringWords(); const was = (await doneRings()).includes(p.token); await markDone(p.token);
      for (const n of await self.registration.getNotifications({ tag: 'ring-' + p.token })) n.close();
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of list) c.postMessage({ cher: 'ringoff', token: p.token });
      if (was) return;   // answered or declined here already: nothing was missed
      const who = p.name || (p.from ? p.from.slice(0, 4) + ' ' + p.from.slice(4) : w.someone);
      await self.registration.showNotification((w.missed || 'Missed call from {0}').replace('{0}', who), { tag: 'ring-' + p.token, silent: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { t: 'missed' } });
    })());
    return;
  }
  if (p.t !== 'ring') return;
  e.waitUntil((async () => {
    if ((await doneRings()).includes(p.token)) return;
    const w = await ringWords();
    const who = p.name || (p.from ? p.from.slice(0, 4) + ' ' + p.from.slice(4) : w.someone);
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) c.postMessage({ cher: 'ring', p });
    await self.registration.showNotification(w.calling.replace('{0}', who), {
      body: w.tap, tag: 'ring-' + p.token, renotify: true, requireInteraction: true, vibrate: [400, 200, 400, 200, 400],
      icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: p,
      actions: [{ action: 'answer', title: w.answer }, { action: 'decline', title: w.decline }] });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const p = e.notification.data || {};
  // Telegrf was open in the background when someone called or asked to connect
  if (p.t === 'ask') {
    e.waitUntil((async () => {
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const hit = list.find(c => new URL(c.url).origin === location.origin);
      if (!hit) { if (e.action !== 'decline') await self.clients.openWindow('./'); return; }
      if (e.action === 'decline') { hit.postMessage({ cher: 'askno' }); return; }
      try { await hit.focus(); } catch (_) {}
      if (e.action === 'answer') hit.postMessage({ cher: 'askyes' });   // tapping the notification itself just opens Telegrf on the question
    })());
    return;
  }
  if (p.t === 'ring' && e.action === 'decline') {   // tell the website, so the caller hears "didn't answer" and the chimes stop
    e.waitUntil((async () => { await markDone(p.token); try { await fetch('/api/ring/off', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: p.token, callee: 1 }) }); } catch (_) {}
      const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); for (const c of list) c.postMessage({ cher: 'ringoff', token: p.token, declined: 1 }); })());
    return;
  }
  if (p.t === 'missed') { e.waitUntil((async () => { const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true }); const hit = list.find(c => new URL(c.url).origin === location.origin); if (hit) { try { await hit.focus(); } catch (_) {} } else await self.clients.openWindow('./'); })()); return; }
  if (e.action === 'decline' || p.t !== 'ring') return;
  e.waitUntil((async () => {
    await markDone(p.token);
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const hit = list.find(c => new URL(c.url).origin === location.origin);
    // An open Telegrf answers; if it can't be brought to the front, open a fresh one that answers.
    if (hit) { let ok = true; try { await hit.focus(); } catch (_) { ok = false; } if (ok) { hit.postMessage({ cher: 'answer', p }); return; } }
    await self.clients.openWindow('./#ring=' + encodeURIComponent(JSON.stringify(p)));
  })());
});

// The open page answered or declined a call: remember it, so the caller's later chimes and hang-up stay quiet.
self.addEventListener('message', e => { const d = e.data || {}; if (d.cher === 'ringdone' && typeof d.token === 'string') e.waitUntil(markDone(d.token)); });
