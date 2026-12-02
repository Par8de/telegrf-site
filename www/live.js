/* Telegrf live reactions: fire, freeze, storm and fireworks that fill the call screen for a few seconds.
   Everything is drawn on this device with a canvas; only the name of the reaction is sent to the others. */
(() => {
  'use strict';
  const KINDS = {
    fire: { emoji: '🔥', name: 'Fire', dur: 4600, grp: 'mood' },
    freeze: { emoji: '🧊', name: 'Freeze', dur: 4800, grp: 'mood' },
    storm: { emoji: '⛈️', name: 'Storm', dur: 5200, grp: 'mood' },
    fireworks: { emoji: '🎆', name: 'Fireworks', dur: 5200, grp: 'party' },
    gold: { emoji: '🎇', name: 'Golden show', dur: 5600, grp: 'party' },
    neon: { emoji: '💥', name: 'Neon burst', dur: 5400, grp: 'party' },
    hail: { emoji: '🌨️', name: 'Hail', dur: 4600, grp: 'mood' },
    balloons: { emoji: '🎈', name: 'Balloons', dur: 5400, grp: 'party' },
    flowers: { emoji: '🌸', name: 'Flowers', dur: 5200, grp: 'love' },
    feathers: { emoji: '🪶', name: 'Feathers', dur: 5600, grp: 'nature' },
    confetti: { emoji: '🎊', name: 'Confetti', dur: 5200, grp: 'party' },
    champagne: { emoji: '🍾', name: 'Champagne', dur: 5600, grp: 'party' },
    egg: { emoji: '🥚', name: 'Egg', dur: 5200, grp: 'petty' },
    leaves: { emoji: '🍂', name: 'Autumn leaves', dur: 5600, grp: 'mood' },
    butterflies: { emoji: '🦋', name: 'Butterflies', dur: 6000, grp: 'nature' },
    dragonflies: { emoji: '', name: 'Dragonflies', dur: 5600, svg: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><ellipse cx="9" cy="11" rx="8" ry="3" transform="rotate(-20 9 11)" fill="#cfe8ff" opacity=".85"/><ellipse cx="23" cy="11" rx="8" ry="3" transform="rotate(20 23 11)" fill="#cfe8ff" opacity=".85"/><ellipse cx="9" cy="16" rx="7" ry="2.6" transform="rotate(10 9 16)" fill="#cfe8ff" opacity=".7"/><ellipse cx="23" cy="16" rx="7" ry="2.6" transform="rotate(-10 23 16)" fill="#cfe8ff" opacity=".7"/><circle cx="16" cy="8" r="2.6" fill="#0ca678"/><rect x="14.6" y="9.5" width="2.8" height="20" rx="1.4" fill="#1098ad"/></svg>', grp: 'nature' },
    bees: { emoji: '🐝', name: 'Bees', dur: 5600, grp: 'nature' },
    bubbles: { emoji: '🫧', name: 'Bubbles', dur: 5800, grp: 'nature' },
    tomatoes: { emoji: '🍅', name: 'Tomatoes', dur: 5200, grp: 'petty' },
    boo: { emoji: '👎', name: 'Boo', dur: 4600, grp: 'petty' },
    zip: { emoji: '🤐', name: 'Zip it', dur: 3800, grp: 'petty' },
    heartbeat: { emoji: '💓', name: 'Heartbeat', dur: 4800, grp: 'love' },
    roses: { emoji: '🌹', name: 'Roses', dur: 5200, grp: 'love' },
    cupid: { emoji: '💘', name: 'Cupid', dur: 4800, grp: 'love' },
    crack: { emoji: '', name: 'Screen crack', dur: 4200, svg: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="5" fill="#7fb3e6" opacity=".35"/><path d="M15 14 9 3M15 14 4 17M15 14l-3 15M15 14l9 15M15 14l14-4M15 14l6-11M12 8l3-1M8 20l4 1M20 22l-2-3M22 12l-1 3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>', grp: 'reactions' },
    brain: { emoji: '🤯', name: 'Mind blown', dur: 4600, grp: 'reactions' },
    check: { emoji: '✅', name: 'Approved', dur: 3600, grp: 'reactions' },
    rain: { emoji: '🌧️', name: 'Rain', dur: 5200, grp: 'mood' },
    asteroids: { emoji: '☄️', name: 'Asteroids', dur: 5200, grp: 'mood' },
    tears: { emoji: '😢', name: 'Tears', dur: 5000, grp: 'reactions' },
    moneygun: { emoji: '💸', name: 'Money gun', dur: 5200, grp: 'hype' },
    money: { emoji: '💵', name: 'Money rain', dur: 5600, grp: 'hype' },
    // v55
    micdrop: { emoji: '🎤', name: 'Mic drop', dur: 3600, grp: 'reactions' },
    facepalm: { emoji: '🤦', name: 'Facepalm', dur: 3400, grp: 'reactions' },
    cringe: { emoji: '😬', name: 'Cringe', dur: 3200, grp: 'reactions' },
    lol: { emoji: '😂', name: 'Dying laughing', dur: 4400, grp: 'reactions' },
    jawdrop: { emoji: '😮', name: 'Jaw drop', dur: 3400, grp: 'reactions' },
    spittake: { emoji: '💦', name: 'Spit take', dur: 3800, grp: 'reactions' },
    sus: { emoji: '🔍', name: 'Sus', dur: 4200, grp: 'reactions' },
    crown: { emoji: '👑', name: 'Crown', dur: 4200, grp: 'hype' },
    trophy: { emoji: '🏆', name: 'Trophy', dur: 4400, grp: 'hype' },
    airhorn: { emoji: '📯', name: 'Air horns', dur: 3600, grp: 'hype' },
    spotlight: { emoji: '🔦', name: 'Spotlight', dur: 4400, grp: 'hype' },
    rocket: { emoji: '🚀', name: 'Rocket', dur: 4200, grp: 'hype' },
    disco: { emoji: '🪩', name: 'Disco ball', dur: 5200, grp: 'hype' },
    pie: { emoji: '🥧', name: 'Pie in the face', dur: 4600, grp: 'petty' },
    snowball: { emoji: '', name: 'Snowball', dur: 3800, grp: 'petty', svg: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="#eef4fb"/><circle cx="16" cy="16" r="11" fill="none" stroke="#b9cbe0" stroke-width="1.5"/><circle cx="12" cy="12" r="3" fill="#fff"/><circle cx="19" cy="19" r="1.6" fill="#c9d8ea"/><circle cx="21" cy="12" r="1.2" fill="#c9d8ea"/></svg>' },
    waterballoon: { emoji: '', name: 'Water balloon', dur: 4400, grp: 'petty', svg: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><ellipse cx="16" cy="14" rx="9" ry="10.5" fill="#2f8fe0"/><ellipse cx="12.5" cy="10" rx="2.6" ry="1.6" fill="#bfe6ff" transform="rotate(-30 12.5 10)"/><path d="M14.5 24.5h3L16 27z" fill="#14569c"/><path d="M5 27q3-3 5 0M22 27q3-3 5 0" stroke="#7cc4ff" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>' },
    plane: { emoji: '', name: 'Paper airplane', dur: 3800, grp: 'petty', svg: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M29 8 3 15l8 3z" fill="#fff" stroke="#9aa3ad" stroke-width="1" stroke-linejoin="round"/><path d="M29 8 11 18l2 8z" fill="#dfe5ec" stroke="#9aa3ad" stroke-width="1" stroke-linejoin="round"/><path d="m13 26 3-5" stroke="#9aa3ad"/></svg>' },
    chicken: { emoji: '🐔', name: 'Rubber chicken', dur: 4200, grp: 'petty' },
    tumbleweed: { emoji: '🌾', name: 'Tumbleweed', dur: 4600, grp: 'petty' },
    crickets: { emoji: '🦗', name: 'Crickets', dur: 4600, grp: 'petty' },
    slowclap: { emoji: '👏', name: 'Slow clap', dur: 4600, grp: 'petty' },
    rainbow: { emoji: '🌈', name: 'Rainbow', dur: 4600, grp: 'mood' },
    sunshine: { emoji: '☀️', name: 'Sunshine', dur: 4400, grp: 'mood' },
    tornado: { emoji: '🌪️', name: 'Tornado', dur: 4600, grp: 'mood' },
    lightning: { emoji: '⚡', name: 'Lightning strike', dur: 4200, grp: 'mood' },
    fog: { emoji: '🌫️', name: 'Fog', dur: 5200, grp: 'mood' },
    shootingstars: { emoji: '🌠', name: 'Shooting stars', dur: 4800, grp: 'mood' },
    kiss: { emoji: '💋', name: 'Kiss marks', dur: 4200, grp: 'love' },
    letter: { emoji: '💌', name: 'Love letter', dur: 4400, grp: 'love' },
    hug: { emoji: '🧸', name: 'Teddy hug', dur: 4600, grp: 'love' },
    candy: { emoji: '🍬', name: 'Candy rain', dur: 5000, grp: 'love' },
    cake: { emoji: '🎂', name: 'Birthday cake', dur: 6200, grp: 'party' },
    pinata: { emoji: '🪅', name: 'Piñata', dur: 5200, grp: 'party' },
    poppers: { emoji: '🎉', name: 'Party poppers', dur: 4200, grp: 'party' },
    pizza: { emoji: '🍕', name: 'Pizza rain', dur: 5000, grp: 'party' },
    waiting: { emoji: '🕰️', name: 'Waiting', dur: 5600, grp: 'reactions' },
    angry: { emoji: '😡', name: 'Angry', dur: 4400, grp: 'reactions' },
    eye: { emoji: '👁️', name: 'Watching you', dur: 4200, grp: 'reactions' },
    popcorn: { emoji: '🍿', name: 'Popcorn', dur: 5600, grp: 'reactions' },
    // signals: say how the chat feels without having to type it
    stop: { emoji: '🛑', name: 'Stop', dur: 3800, signal: true },
    slow: { emoji: '⚠️', name: 'Slow down', dur: 3800, signal: true },
    red: { emoji: '🔴', name: 'Red light', dur: 3800, signal: true },
    yellow: { emoji: '🟡', name: 'Yellow light', dur: 3800, signal: true },
    green: { emoji: '🟢', name: 'Green light', dur: 3800, signal: true }
  };
  if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
  };
  const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const rand = (a, b) => a + Math.random() * (b - a);
  function rng(seed) { let x = seed >>> 0 || 1; return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; }; }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // how strong the effect is over time: rises quickly, holds, fades out
  const env = (t, dur, inT, outT) => clamp(Math.min(t / inT, (dur - t) / outT), 0, 1);

  let cv = null, g = null, W = 0, H = 0, DPR = 1, S = 1, run = null, onEvent = null;
  function canvas() {
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'livefx'; cv.setAttribute('aria-hidden', 'true');
      document.body.appendChild(cv); g = cv.getContext('2d');
    }
    DPR = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth, h = window.innerHeight;
    if (cv.width !== Math.round(w * DPR) || cv.height !== Math.round(h * DPR)) { cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR); }
    W = w; H = h; S = clamp(Math.min(w, h) / 400, 0.8, 2.2);
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    return cv;
  }
  // a soft glowing dot, drawn once and reused thousands of times
  const sprites = {};
  function sprite(key, stops, size) {
    if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    const gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => gr.addColorStop(o, col)); x.fillStyle = gr; x.fillRect(0, 0, size, size);
    return (sprites[key] = c);
  }

  // ---------- fire: flames rising from the bottom, embers, heat glow ----------
  const FLAME = [
    ['f0', [[0, 'rgba(255,235,170,.9)'], [0.35, 'rgba(255,190,80,.7)'], [1, 'rgba(255,120,20,0)']]],
    ['f1', [[0, 'rgba(255,200,90,.95)'], [0.45, 'rgba(255,120,20,.6)'], [1, 'rgba(230,60,0,0)']]],
    ['f2', [[0, 'rgba(255,120,30,.8)'], [0.5, 'rgba(210,50,5,.45)'], [1, 'rgba(150,20,0,0)']]],
    ['f3', [[0, 'rgba(160,40,10,.45)'], [0.6, 'rgba(90,20,10,.2)'], [1, 'rgba(40,10,10,0)']]]
  ];
  function fire(st, t, dt, I) {
    const rm = st.rm;
    if (!st.p) { st.p = []; st.e = []; }
    // heat: the room warms up from the bottom
    let gr = g.createLinearGradient(0, H, 0, H * 0.25);
    gr.addColorStop(0, `rgba(255,100,15,${0.42 * I})`); gr.addColorStop(0.45, `rgba(255,70,0,${0.14 * I})`); gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = `rgba(255,80,0,${0.06 * I})`; g.fillRect(0, 0, W, H);
    // new flame puffs along the bottom edge
    st.acc = (st.acc || 0) + (rm ? 0.5 : 1) * (W / 26) * I * dt / 16; const n = Math.floor(st.acc); st.acc -= n;
    for (let i = 0; i < n; i++) {
      const x = rand(-0.05, 1.05) * W, big = 0.6 + 0.4 * Math.sin(x / W * 9 + t / 300) ** 2;
      st.p.push({ x, y: H + rand(0, 30), vx: rand(-0.3, 0.3), vy: -rand(2.6, 5.6) * S * big, life: 0, max: rand(650, 1250) * (0.7 + big * 0.5), r: rand(22, 46) * S * big, seed: Math.random() * 100 });
    }
    if (Math.random() < 0.5 * I) st.e.push({ x: rand(0, W), y: H - rand(0, H * 0.2), vx: rand(-0.6, 0.6), vy: -rand(2, 5) * S, life: 0, max: rand(1200, 2400), r: rand(1.2, 2.6) * S });
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const p of st.p) {
      p.life += dt; const k = p.life / p.max; if (k >= 1) continue;
      p.x += (p.vx + Math.sin(t / 180 + p.seed) * 0.9) * dt / 16; p.y += p.vy * dt / 16; p.vy *= 0.997;
      const idx = Math.min(3, Math.floor(k * 4.2)), sp = sprite(FLAME[idx][0], FLAME[idx][1], 64);
      const r = p.r * (k < 0.3 ? 0.7 + k : 1.0 - (k - 0.3) * 0.9);
      g.globalAlpha = I * (k < 0.1 ? k * 10 : 1) * (1 - k * 0.7) * 0.5;
      g.drawImage(sp, p.x - r * 0.8, p.y - r * 1.6, r * 1.6, r * 3.2);   // tall and narrow, like a flame tongue
    }
    const em = sprite('ember', [[0, 'rgba(255,240,180,1)'], [0.4, 'rgba(255,150,40,.8)'], [1, 'rgba(255,80,0,0)']], 16);
    for (const p of st.e) {
      p.life += dt; const k = p.life / p.max; if (k >= 1) continue;
      p.x += (p.vx + Math.sin(p.life / 120) * 0.8) * dt / 16; p.y += p.vy * dt / 16;
      g.globalAlpha = I * (1 - k) * (0.6 + 0.4 * Math.sin(p.life / 40));
      g.drawImage(em, p.x - p.r * 3, p.y - p.r * 3, p.r * 6, p.r * 6);
    }
    g.restore();
    st.p = st.p.filter(p => p.life < p.max); st.e = st.e.filter(p => p.life < p.max);
  }

  // ---------- freeze: frost creeps in from the edges, the room turns blue, snow falls ----------
  function frostLayer() {
    const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    const x = c.getContext('2d'); x.setTransform(DPR, 0, 0, DPR, 0, 0);
    // frosted haze, thicker at the edges
    const gr = x.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.hypot(W, H) * 0.55);
    gr.addColorStop(0, 'rgba(210,235,255,0)'); gr.addColorStop(0.6, 'rgba(210,235,255,.35)'); gr.addColorStop(1, 'rgba(235,248,255,.8)');
    x.fillStyle = gr; x.fillRect(0, 0, W, H);
    // ice crystals: branching feathers growing in from every edge
    x.lineCap = 'round';
    const branch = (px, py, ang, len, w, depth) => {
      if (depth > 4 || len < 4) return;
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
      x.strokeStyle = `rgba(255,255,255,${0.55 - depth * 0.08})`; x.lineWidth = w;
      x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
      const steps = 3 + Math.floor(Math.random() * 3);
      for (let i = 1; i <= steps; i++) {
        const f = i / (steps + 1), bx = px + (ex - px) * f, by = py + (ey - py) * f, l2 = len * (0.45 - f * 0.2);
        branch(bx, by, ang + 1.05 + rand(-0.15, 0.15), l2, w * 0.6, depth + 1);
        branch(bx, by, ang - 1.05 + rand(-0.15, 0.15), l2, w * 0.6, depth + 1);
      }
      branch(ex, ey, ang + rand(-0.4, 0.4), len * 0.55, w * 0.8, depth + 1);
    };
    const per = Math.round((W + H) / 38);
    for (let i = 0; i < per; i++) {
      const side = i % 4, f = Math.random();
      const [px, py, a] = side === 0 ? [f * W, -4, Math.PI / 2] : side === 1 ? [W + 4, f * H, Math.PI] : side === 2 ? [f * W, H + 4, -Math.PI / 2] : [-4, f * H, 0];
      branch(px, py, a + rand(-0.6, 0.6), rand(40, 110) * S, 1.6 * S, 0);
    }
    // sparkle
    for (let i = 0; i < 400; i++) { const px = rand(0, W), py = rand(0, H), d = Math.min(px, py, W - px, H - py) / Math.min(W, H); if (Math.random() > d * 3) { x.fillStyle = `rgba(255,255,255,${rand(0.3, 0.9)})`; x.fillRect(px, py, 1.4, 1.4); } }
    return c;
  }
  function freeze(st, t, dt, I, dur) {
    if (!st.frost) { st.frost = frostLayer(); st.tmp = document.createElement('canvas'); st.tmp.width = st.frost.width; st.tmp.height = st.frost.height; st.flakes = []; }
    g.fillStyle = `rgba(120,180,255,${0.2 * I})`; g.fillRect(0, 0, W, H);
    // frost grows inward over the first 1.6 seconds, then melts away at the end
    const grow = clamp(t / 1600, 0, 1), ease = 1 - (1 - grow) ** 3;
    const x = st.tmp.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, st.tmp.width, st.tmp.height); x.drawImage(st.frost, 0, 0);
    x.globalCompositeOperation = 'destination-out';
    const cx = st.tmp.width / 2, cy = st.tmp.height / 2, R = Math.hypot(cx, cy);
    const inner = R * (1.05 - ease * 0.72);
    const gr = x.createRadialGradient(cx, cy, Math.max(0, inner - R * 0.25), cx, cy, inner);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, st.tmp.width, st.tmp.height);
    g.save(); g.globalAlpha = clamp((dur - t) / 900, 0, 1); g.drawImage(st.tmp, 0, 0, W, H); g.restore();
    // snow
    const n = st.rm ? 1 : 3;
    if (t < dur - 900) for (let i = 0; i < n; i++) st.flakes.push({ x: rand(-20, W + 20), y: -10, r: rand(1, 3.4) * S, vy: rand(0.6, 1.8) * S, sw: rand(0.4, 1.4), ph: rand(0, 6), big: Math.random() < 0.12 });
    const fl = sprite('snow', [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']], 16);
    g.save(); g.strokeStyle = 'rgba(255,255,255,.85)';
    for (const f of st.flakes) {
      f.y += f.vy * dt / 16; f.x += Math.sin(t / 600 + f.ph) * f.sw * dt / 16;
      g.globalAlpha = I * 0.9;
      if (f.big) {   // a six-armed snowflake
        const r = f.r * 2.4; g.lineWidth = Math.max(1, f.r * 0.35); g.beginPath();
        for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + t / 1500 + f.ph; g.moveTo(f.x - Math.cos(a) * r, f.y - Math.sin(a) * r); g.lineTo(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r); }
        g.stroke();
      } else g.drawImage(fl, f.x - f.r * 2, f.y - f.r * 2, f.r * 4, f.r * 4);
    }
    g.restore(); st.flakes = st.flakes.filter(f => f.y < H + 20);
  }

  // ---------- storm: dark clouds roll in, rain, lightning and thunder ----------
  function cloudSprite() {
    const k = 'cloud'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
    for (let i = 0; i < 70; i++) {
      const px = rand(70, 442), py = rand(90, 190) - Math.sin((px - 70) / 372 * Math.PI) * 50, r = rand(30, 70);
      const gr = x.createRadialGradient(px, py - r * 0.3, 0, px, py, r);
      const sh = Math.round(rand(40, 75));
      gr.addColorStop(0, `rgba(${sh + 25},${sh + 28},${sh + 38},.55)`); gr.addColorStop(1, `rgba(${sh},${sh + 2},${sh + 10},0)`);
      x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    return (sprites[k] = c);
  }
  function bolt(x0, y0, x1, y1, spread) {
    const pts = [[x0, y0], [x1, y1]];
    for (let pass = 0; pass < 6; pass++) {
      for (let i = pts.length - 1; i > 0; i--) { const a = pts[i - 1], b = pts[i]; pts.splice(i, 0, [(a[0] + b[0]) / 2 + rand(-spread, spread), (a[1] + b[1]) / 2 + rand(-spread * 0.3, spread * 0.3)]); }
      spread *= 0.55;
    }
    return pts;
  }
  function storm(st, t, dt, I, dur) {
    if (!st.clouds) {
      st.clouds = []; for (let i = 0; i < 7; i++) st.clouds.push({ x: rand(-0.3, 1.0) * W, y: rand(-0.06, 0.16) * H, s: rand(0.9, 1.6) * S, v: rand(0.08, 0.25) * S * (i % 2 ? 1 : -1) });
      st.rain = []; st.strikes = (st.rm ? [] : [1050, 2700, 2900]).map(at => ({ at, done: false }));
      st.flash = 0; st.bolt = null;
    }
    // the room goes dark, darkest at the top
    let gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, `rgba(8,10,18,${0.82 * I})`); gr.addColorStop(0.5, `rgba(14,18,30,${0.55 * I})`); gr.addColorStop(1, `rgba(20,24,36,${0.4 * I})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // lightning
    for (const s of st.strikes) if (!s.done && t >= s.at) {
      s.done = true; st.flash = 1;
      const x0 = rand(0.2, 0.8) * W; st.bolt = { pts: bolt(x0, H * 0.08, x0 + rand(-0.25, 0.25) * W, H * rand(0.5, 0.75), W * 0.18), life: 0 };
      if (onEvent) onEvent('thunder');
    }
    // clouds, lit from below during a flash
    const cs = cloudSprite();
    g.save();
    for (const c of st.clouds) {
      c.x += c.v * dt / 16; const w = 512 * c.s * 0.9, h = 256 * c.s * 0.9;
      g.globalAlpha = I; g.drawImage(cs, c.x - w * 0.2, c.y - h * 0.3, w, h);
      if (st.flash > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = st.flash * 0.35 * I; g.drawImage(cs, c.x - w * 0.2, c.y - h * 0.3, w, h); g.globalCompositeOperation = 'source-over'; }
    }
    g.restore();
    // rain
    if (t < dur - 600) for (let i = 0; i < (st.rm ? 3 : 9); i++) st.rain.push({ x: rand(-0.1, 1.1) * W, y: rand(-40, H * 0.3), l: rand(14, 26) * S, v: rand(13, 19) * S });
    g.save(); g.strokeStyle = 'rgba(190,210,240,.38)'; g.lineWidth = Math.max(1, S * 0.9); g.beginPath();
    for (const r of st.rain) { r.y += r.v * dt / 16; r.x -= r.v * 0.18 * dt / 16; g.moveTo(r.x, r.y); g.lineTo(r.x + r.l * 0.18, r.y - r.l); }
    g.globalAlpha = I; g.stroke(); g.restore(); st.rain = st.rain.filter(r => r.y < H + 30);
    // the bolt and the flash
    if (st.bolt) {
      const b = st.bolt; b.life += dt; const k = b.life / 260;
      if (k < 1) {
        const a = (1 - k) * (k < 0.25 || k > 0.45 ? 1 : 0.35);
        g.save(); g.lineJoin = 'round'; g.shadowColor = 'rgba(170,200,255,1)'; g.shadowBlur = 24 * S;
        g.strokeStyle = `rgba(235,240,255,${a})`; g.lineWidth = 3 * S; g.beginPath(); b.pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
        g.lineWidth = 1.2 * S; g.strokeStyle = `rgba(255,255,255,${a})`; g.stroke(); g.restore();
      } else st.bolt = null;
    }
    if (st.flash > 0) { g.fillStyle = `rgba(225,232,255,${st.flash * 0.45})`; g.fillRect(0, 0, W, H); st.flash = Math.max(0, st.flash - dt / 170); }
  }

  // ---------- fireworks: rockets climb, burst into colored sparks that fall and twinkle ----------
  const PAL = [[255, 210, 90], [255, 80, 120], [90, 200, 255], [140, 255, 140], [255, 120, 40], [210, 130, 255], [255, 255, 255]];
  // O: the kind of show. pal: colors, n: sparks per burst, pw: burst size, count: rockets, gap: time between them,
  // life: how long sparks last, drag/grav: how they slow and fall, ring2: a second inner ring, ty: how high they burst
  const SHOW = { pal: null, n: 110, pw: [4.2, 6.2], count: 7, gap: [420, 560], life: [1100, 1700], drag: 0.985, grav: 0.06, ring2: false, ty: [0.12, 0.42], w: 2 };
  function fireworks(st, t, dt, I, dur, O) {
    O = Object.assign({}, SHOW, O || {}); const pal = O.pal || PAL;
    if (!st.rk) {
      st.rk = []; st.sp = []; const n = st.rm ? Math.ceil(O.count / 2) : O.count;
      st.plan = Array.from({ length: n }, (_, i) => ({ at: 150 + i * rand(O.gap[0], O.gap[1]), done: false }));
    }
    g.fillStyle = `rgba(4,6,18,${0.5 * I})`; g.fillRect(0, 0, W, H);
    for (const p of st.plan) if (!p.done && t >= p.at && t < dur - 1400) {
      p.done = true;
      const x = rand(0.15, 0.85) * W, ty = rand(O.ty[0], O.ty[1]) * H;
      st.rk.push({ x, y: H + 10, tx: x + rand(-0.08, 0.08) * W, ty, v: rand(0.85, 1.05), trail: [] });
      if (onEvent) onEvent('launch');
    }
    const dot = sprite('spark', [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']], 16);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const r of st.rk) {
      if (r.dead) continue;
      const sp = 9 * S * r.v * dt / 16; const dx = r.tx - r.x, dy = r.ty - r.y, d = Math.hypot(dx, dy);
      r.trail.push([r.x, r.y]); if (r.trail.length > 10) r.trail.shift();
      if (d < sp) {
        r.dead = true; if (onEvent) onEvent('bang');
        const pick = () => pal[Math.floor(Math.random() * pal.length)];
        const col = pick(), col2 = Math.random() < 0.5 ? pick() : col;
        const n = Math.round((st.rm ? O.n / 2 : O.n) * (0.8 + Math.random() * 0.4)), pw = rand(O.pw[0], O.pw[1]) * S;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand(-0.05, 0.05), s = pw * (0.55 + Math.random() * 0.45);
          st.sp.push({ x: r.tx, y: r.ty, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, max: rand(O.life[0], O.life[1]), col: i % 2 ? col : col2, px: r.tx, py: r.ty });
        }
        if (O.ring2) { const c3 = pick(), m = Math.round(n * 0.5); for (let i = 0; i < m; i++) { const a = (i / m) * Math.PI * 2; const q = pw * rand(0.36, 0.48); st.sp.push({ x: r.tx, y: r.ty, vx: Math.cos(a) * q, vy: Math.sin(a) * q, life: 0, max: rand(O.life[0], O.life[1]) * 0.8, col: c3, px: r.tx, py: r.ty }); } }
        st.flash = O.flash || 0.25;
        continue;
      }
      r.x += dx / d * sp; r.y += dy / d * sp;
      g.globalAlpha = I; g.strokeStyle = 'rgba(255,220,160,.8)'; g.lineWidth = 2 * S; g.beginPath();
      r.trail.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.lineTo(r.x, r.y); g.stroke();
      g.drawImage(dot, r.x - 6 * S, r.y - 6 * S, 12 * S, 12 * S);
    }
    for (const p of st.sp) {
      p.life += dt; const k = p.life / p.max; if (k >= 1) continue;
      p.px = p.x; p.py = p.y;
      const f = Math.pow(O.drag, dt / 16); p.vx *= f; p.vy = p.vy * f + O.grav * S * dt / 16;
      p.x += p.vx * dt / 16; p.y += p.vy * dt / 16;
      const tw = k > 0.6 ? (Math.random() < 0.5 ? 1 : 0.3) : 1, a = I * (1 - k) * tw;
      const [cr, cg, cb] = p.col;
      g.globalAlpha = a; g.strokeStyle = `rgb(${cr},${cg},${cb})`; g.lineWidth = O.w * S * (1 - k * 0.5);
      const tl = O.tail || 2.5; g.beginPath(); g.moveTo(p.px - p.vx * tl, p.py - p.vy * tl); g.lineTo(p.x, p.y); g.stroke();
      g.globalAlpha = a * 0.8; g.drawImage(dot, p.x - 3 * S, p.y - 3 * S, 6 * S, 6 * S);
    }
    g.restore();
    if (st.flash) { g.fillStyle = `rgba(255,240,220,${st.flash * 0.5})`; g.fillRect(0, 0, W, H); st.flash = Math.max(0, st.flash - dt / 400); }
    st.sp = st.sp.filter(p => p.life < p.max); st.rk = st.rk.filter(r => !r.dead);
  }


  // two bigger shows
  const GOLD = [[255, 205, 90], [255, 228, 150], [255, 255, 235], [255, 170, 60]];
  const NEON = [[255, 60, 200], [60, 230, 255], [170, 90, 255], [80, 255, 170], [255, 90, 120]];
  const gold = (st, t, dt, I, dur) => fireworks(st, t, dt, I, dur, { pal: GOLD, n: 170, pw: [6.5, 8.5], count: 5, gap: [560, 700], life: [1700, 2400], drag: 0.978, grav: 0.07, tail: 5, w: 2.4, ty: [0.14, 0.34], flash: 0.35 });
  const neon = (st, t, dt, I, dur) => fireworks(st, t, dt, I, dur, { pal: NEON, n: 160, pw: [7, 9.5], count: 6, gap: [480, 620], life: [1300, 1900], drag: 0.982, grav: 0.05, ring2: true, w: 2.6, ty: [0.15, 0.4], flash: 0.35 });

  // ---------- hail: ice pellets pelting down and bouncing ----------
  function hail(st, t, dt, I, dur) {
    if (!st.h) st.h = [];
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(30,40,58,${0.7 * I})`); gr.addColorStop(1, `rgba(60,75,95,${0.35 * I})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (t < dur - 700) for (let i = 0; i < (st.rm ? 2 : 6); i++) st.h.push({ x: rand(-0.1, 1.05) * W, y: rand(-60, -10), r: rand(2, 5.5) * S, vy: rand(14, 21) * S, vx: rand(2, 3.5) * S, floor: H - rand(0, 0.12) * H, b: 0, life: 1 });
    const pel = sprite('hail', [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(225,240,255,.9)'], [0.8, 'rgba(170,200,230,.5)'], [1, 'rgba(170,200,230,0)']], 24);
    g.save();
    for (const p of st.h) {
      p.vy += 0.5 * S * dt / 16; p.x += p.vx * dt / 16 * (p.b ? 0.4 : 1); p.y += p.vy * dt / 16;
      if (p.y > p.floor && p.vy > 0) { if (p.b < 2) { p.vy *= -0.32; p.b++; p.vx = rand(-2, 2) * S; } else p.life = 0; }
      if (p.b) p.life -= dt / 900;
      g.globalAlpha = I * Math.max(0, p.life);
      if (!p.b) { g.strokeStyle = 'rgba(220,235,255,.35)'; g.lineWidth = p.r; g.beginPath(); g.moveTo(p.x - p.vx * 1.6, p.y - p.vy * 1.6); g.lineTo(p.x, p.y); g.stroke(); }
      g.drawImage(pel, p.x - p.r * 1.3, p.y - p.r * 1.3, p.r * 2.6, p.r * 2.6);
    }
    g.restore(); st.h = st.h.filter(p => p.life > 0 && p.x < W + 40);
  }

  // ---------- balloons: a bunch floating up with their strings ----------
  const BAL = ['#ff4d6d', '#ffb703', '#3a86ff', '#8338ec', '#06d6a0', '#ff70a6', '#fb5607', '#ffffff'];
  function balloons(st, t, dt, I, dur) {
    if (!st.b) { st.b = []; const n = st.rm ? 8 : 16; for (let i = 0; i < n; i++) st.b.push({ x: rand(0.04, 0.96) * W, y: H + rand(40, H * 0.9), r: rand(26, 44) * S, v: rand(2.4, 3.6) * S, ph: rand(0, 6), col: BAL[i % BAL.length] }); }
    g.save();
    for (const b of st.b) {
      b.y -= b.v * dt / 16; const sway = Math.sin(t / 700 + b.ph) * 10 * S, x = b.x + sway, y = b.y, r = b.r, tilt = Math.sin(t / 700 + b.ph + 0.6) * 0.12;
      g.globalAlpha = I;
      // string
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.1 * S; g.beginPath(); g.moveTo(x, y + r * 1.18);
      g.bezierCurveTo(x - 8 * S, y + r * 1.8, x + 8 * S, y + r * 2.4, x - Math.sin(t / 500 + b.ph) * 6 * S, y + r * 3.2); g.stroke();
      // knot
      g.fillStyle = b.col; g.beginPath(); g.moveTo(x, y + r * 1.08); g.lineTo(x - r * 0.13, y + r * 1.25); g.lineTo(x + r * 0.13, y + r * 1.25); g.closePath(); g.fill();
      // balloon with shine
      g.save(); g.translate(x, y); g.rotate(tilt);
      const gr = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.2);
      gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(0.18, b.col); gr.addColorStop(1, shade(b.col, -0.35));
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 0.88, r * 1.1, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.restore();
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = c => Math.round(clamp(c + (k < 0 ? c * k : (255 - c) * k), 0, 255));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  // ---------- flowers and petals drifting down ----------
  const FLW = [['#ff8fab', '#ffd6e0'], ['#ffffff', '#ffe8a3'], ['#ff4d6d', '#ffb3c1'], ['#ffd166', '#fff1c1'], ['#c77dff', '#e9d5ff']];
  function flowers(st, t, dt, I, dur) {
    if (!st.f) st.f = [];
    if (!st.f.length && !st.seed) { st.seed = 1; for (let i = 0; i < (st.rm ? 12 : 30); i++) st.f.push({ x: rand(-0.05, 1.05) * W, y: rand(-0.5, 0.15) * H, r: rand(8, 18) * S, vy: rand(1.8, 3) * S, ph: rand(0, 6), rot: rand(0, 6), vr: rand(-0.03, 0.03), c: FLW[Math.floor(Math.random() * FLW.length)], petal: Math.random() < 0.45 }); }
    if (t < dur - 1200 && Math.random() < (st.rm ? 0.3 : 0.75)) st.f.push({ x: rand(-0.05, 1.05) * W, y: -30, r: rand(8, 18) * S, vy: rand(1.8, 3) * S, ph: rand(0, 6), rot: rand(0, 6), vr: rand(-0.03, 0.03), c: FLW[Math.floor(Math.random() * FLW.length)], petal: Math.random() < 0.45 });
    g.save();
    for (const f of st.f) {
      f.y += f.vy * dt / 16; f.x += Math.sin(t / 650 + f.ph) * 1.1 * S * dt / 16; f.rot += f.vr * dt / 16;
      g.globalAlpha = I; g.save(); g.translate(f.x, f.y); g.rotate(f.rot);
      if (f.petal) { g.scale(1, 0.6 + 0.4 * Math.abs(Math.sin(t / 400 + f.ph))); g.fillStyle = f.c[0]; g.beginPath(); g.ellipse(0, 0, f.r * 0.45, f.r * 0.8, 0, 0, Math.PI * 2); g.fill(); }
      else {
        for (let k = 0; k < 5; k++) { g.rotate(Math.PI * 2 / 5); const gr = g.createLinearGradient(0, 0, 0, -f.r); gr.addColorStop(0, f.c[1]); gr.addColorStop(1, f.c[0]); g.fillStyle = gr; g.beginPath(); g.ellipse(0, -f.r * 0.55, f.r * 0.38, f.r * 0.58, 0, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#ffcf33'; g.beginPath(); g.arc(0, 0, f.r * 0.2, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
    g.restore(); st.f = st.f.filter(f => f.y < H + 40);
  }

  // ---------- feathers floating down, rocking side to side ----------
  function featherShape(L) {
    const k = 'feather'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = 64; c.height = 192; const x = c.getContext('2d'); x.translate(32, 8);
    const gr = x.createLinearGradient(-26, 0, 26, 0); gr.addColorStop(0, 'rgba(225,225,235,.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(215,215,228,.95)');
    x.fillStyle = gr; x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(26, 30, 24, 110, 4, 150); x.lineTo(0, 176); x.lineTo(-4, 150); x.bezierCurveTo(-24, 110, -26, 30, 0, 0); x.fill();
    x.strokeStyle = 'rgba(190,190,205,.9)'; x.lineWidth = 1;
    for (let i = 12; i < 145; i += 7) { x.beginPath(); x.moveTo(0, i); x.lineTo(-20 * Math.sin(Math.min(1, i / 60) * 1.5), i - 10); x.moveTo(0, i); x.lineTo(20 * Math.sin(Math.min(1, i / 60) * 1.5), i - 10); x.stroke(); }
    x.strokeStyle = 'rgba(170,170,185,1)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 2); x.lineTo(0, 180); x.stroke();
    return (sprites[k] = c);
  }
  function feathers(st, t, dt, I, dur) {
    if (!st.fe) { st.fe = []; const n = st.rm ? 7 : 14; for (let i = 0; i < n; i++) st.fe.push({ x: rand(0.05, 0.95) * W, y: rand(-0.45, 0.25) * H, s: rand(0.45, 0.8) * S, vy: rand(1.3, 2.1) * S, ph: rand(0, 6), amp: rand(30, 60) * S }); }
    const sp = featherShape();
    g.save();
    for (const f of st.fe) {
      f.y += f.vy * dt / 16 * (0.6 + 0.4 * Math.abs(Math.cos(t / 900 + f.ph)));
      const sw = Math.sin(t / 900 + f.ph), x = f.x + sw * f.amp, rot = sw * 0.6 + 0.3;
      g.globalAlpha = I * 0.95; g.save(); g.translate(x, f.y); g.rotate(rot);
      g.drawImage(sp, -32 * f.s, -96 * f.s, 64 * f.s, 192 * f.s); g.restore();
    }
    g.restore();
  }

  // ---------- signals: stop sign, slow down sign, traffic lights ----------
  const TXT = { stop: 'STOP', slow1: 'SLOW', slow2: 'DOWN', red: 'Stop', yellow: 'Slow down', green: 'Go ahead', boo: 'BOO', micdrop: 'MIC DROP', ha: 'HA', haha: 'HAHA', sus: 'SUS', blow: 'Tap to blow out the candles', popcorn: 'POPCORN', waiting: 'Waiting' };
  const pop = t => { const k = clamp(t / 380, 0, 1), c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  function vignette(rgb, a) {
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(1, `rgba(${rgb},${a})`); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(5,7,12,' + (a * 0.45) + ')'; g.fillRect(0, 0, W, H);
  }
  function fitText(txt, maxW, size) { g.font = `900 ${size}px "Plus Jakarta Sans",system-ui,sans-serif`; const w = g.measureText(txt).width; if (w > maxW) g.font = `900 ${size * maxW / w}px "Plus Jakarta Sans",system-ui,sans-serif`; }
  function signFrame(t, I, draw) {
    const s = pop(t), shake = t > 380 && t < 700 ? Math.sin(t / 22) * 4 * S * (700 - t) / 320 : 0;
    g.save(); g.globalAlpha = I; g.translate(W / 2 + shake, H * 0.42); g.scale(s, s);
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 30 * S; g.shadowOffsetY = 10 * S;
    draw(); g.restore();
  }
  function stop(st, t, dt, I) {
    vignette('220,20,30', 0.55 * I);
    const R = Math.min(W, H) * 0.3;
    signFrame(t, I, () => {
      const oct = r => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
      g.fillStyle = '#fff'; oct(R); g.fill(); g.shadowColor = 'transparent';
      const gr = g.createLinearGradient(0, -R, 0, R); gr.addColorStop(0, '#e5283a'); gr.addColorStop(1, '#a8101e');
      g.fillStyle = gr; oct(R * 0.9); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = R * 0.035; oct(R * 0.84); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(TXT.stop, R * 1.4, R * 0.5); g.fillText(TXT.stop, 0, R * 0.03);
    });
  }
  function slow(st, t, dt, I) {
    vignette('255,190,0', 0.45 * I);
    const R = Math.min(W, H) * 0.32;
    signFrame(t, I, () => {
      const dia = r => { g.beginPath(); g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); };
      g.fillStyle = '#1a1a1a'; dia(R); g.fill(); g.shadowColor = 'transparent';
      const gr = g.createLinearGradient(0, -R, 0, R); gr.addColorStop(0, '#ffd23f'); gr.addColorStop(1, '#f4a800');
      g.fillStyle = gr; dia(R * 0.92); g.fill();
      g.strokeStyle = '#1a1a1a'; g.lineWidth = R * 0.04; dia(R * 0.82); g.stroke();
      g.fillStyle = '#1a1a1a'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fitText(TXT.slow1, R * 1.05, R * 0.3); g.fillText(TXT.slow1, 0, -R * 0.15); fitText(TXT.slow2, R * 1.05, R * 0.3); g.fillText(TXT.slow2, 0, R * 0.2);
    });
  }
  const LAMPS = { red: ['255,40,40', 0], yellow: ['255,190,20', 1], green: ['40,220,90', 2] };
  function light(which) {
    return (st, t, dt, I) => {
      const [rgb, on] = LAMPS[which];
      vignette(rgb, 0.5 * I);
      const r = Math.min(W, H) * 0.085, hw = r * 1.55, hh = r * 4.6, flick = t < 380 ? 0.5 + 0.5 * Math.sin(t / 30) : 1;
      signFrame(t, I, () => {
        g.fillStyle = '#16191f'; g.beginPath(); g.roundRect(-hw, -hh, hw * 2, hh * 2, r * 0.6); g.fill(); g.shadowColor = 'transparent';
        g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2 * S; g.stroke();
        for (let i = 0; i < 3; i++) {
          const y = (i - 1) * r * 2.9, [c] = Object.values(LAMPS)[i];
          g.fillStyle = '#0a0b0e'; g.beginPath(); g.arc(0, y, r * 1.12, 0, Math.PI * 2); g.fill();
          if (i === on) {
            g.save(); g.globalCompositeOperation = 'lighter';
            const halo = g.createRadialGradient(0, y, r * 0.5, 0, y, r * 4.5); halo.addColorStop(0, `rgba(${c},${0.55 * flick})`); halo.addColorStop(1, `rgba(${c},0)`);
            g.fillStyle = halo; g.beginPath(); g.arc(0, y, r * 4.5, 0, Math.PI * 2); g.fill(); g.restore();
            const gr = g.createRadialGradient(-r * 0.3, y - r * 0.3, r * 0.1, 0, y, r);
            gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, `rgba(${c},1)`); gr.addColorStop(1, `rgba(${c},.85)`);
            g.globalAlpha = I * flick; g.fillStyle = gr; g.beginPath(); g.arc(0, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = I;
          } else { g.fillStyle = `rgba(${c},.13)`; g.beginPath(); g.arc(0, y, r, 0, Math.PI * 2); g.fill(); }
        }
        const label = TXT[which]; g.font = `800 ${r * 0.85}px "Plus Jakarta Sans",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const lw = g.measureText(label).width + r * 1.4, ly = hh + r * 1.3;
        g.fillStyle = `rgba(${rgb},.92)`; g.beginPath(); g.roundRect(-lw / 2, ly - r * 0.75, lw, r * 1.5, r * 0.75); g.fill();
        g.fillStyle = which === 'yellow' ? '#1a1a1a' : '#fff'; g.fillText(label, 0, ly + r * 0.04);
      });
    };
  }


  // ---------- confetti: two cannons fire from the bottom corners, then it flutters down ----------
  const CONF = ['#ff4d6d', '#ffd166', '#06d6a0', '#118ab2', '#8338ec', '#ff9f1c', '#ffffff', '#3a86ff'];
  function confetti(st, t, dt, I) {
    if (!st.c) {
      st.c = []; const n = st.rm ? 90 : 230;
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0, a = (left ? -60 : -120) * Math.PI / 180 + rand(-0.32, 0.32), sp = rand(13, 24) * S;
        st.c.push({ x: left ? -10 : W + 10, y: H + 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, w: rand(6, 10) * S, h: rand(10, 17) * S, col: CONF[i % CONF.length], rot: rand(0, 6), vr: rand(-0.2, 0.2), fl: rand(0, 6), vf: rand(0.12, 0.3), ph: rand(0, 6), dot: Math.random() < 0.15, delay: left ? 0 : 140 });
      }
      if (onEvent) { onEvent('pop'); setTimeout(() => onEvent && onEvent('pop'), 140); }
    }
    g.save();
    for (const p of st.c) {
      if (t < p.delay) continue;
      const k = dt / 16; p.vx *= Math.pow(0.975, k); p.vy += 0.32 * S * k; if (p.vy > 2.4 * S) p.vy = 2.4 * S;
      p.x += (p.vx + (p.vy > 0 ? Math.sin(t / 300 + p.ph) * 1.2 * S : 0)) * k; p.y += p.vy * k; p.rot += p.vr * k; p.fl += p.vf * k;
      g.globalAlpha = I; g.fillStyle = p.col; g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
      if (p.dot) { g.beginPath(); g.arc(0, 0, p.w * 0.5, 0, Math.PI * 2); g.fill(); }
      else { const c = Math.cos(p.fl); g.scale(1, c); g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); if (c < 0) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); } }
      g.restore();
    }
    g.restore();
  }

  // ---------- champagne: a gold bottle shakes, the cork pops, foam sprays and bubbles fill the room ----------
  function champagne(st, t, dt, I, dur) {
    const Hb = Math.min(W, H) * 0.62, ang = 0.42, bx = W * 0.26, by = H * 0.97;
    if (!st.init) { st.init = 1; st.sp = []; st.bub = []; st.popped = false; }
    g.fillStyle = `rgba(30,20,5,${0.35 * I})`; g.fillRect(0, 0, W, H);
    const gl = g.createRadialGradient(W * 0.6, H * 0.3, 0, W * 0.6, H * 0.3, Math.max(W, H) * 0.8);
    gl.addColorStop(0, `rgba(255,214,110,${0.28 * I})`); gl.addColorStop(1, 'rgba(255,214,110,0)'); g.fillStyle = gl; g.fillRect(0, 0, W, H);
    const rise = clamp(t / 420, 0, 1), ease = 1 - (1 - rise) ** 3, shake = t > 420 && t < 760 ? Math.sin(t / 16) * 0.05 : 0;
    const a = ang + shake, yOff = (1 - ease) * Hb * 0.9;
    const tip = { x: bx + Math.sin(a) * Hb * 1.02, y: by + yOff - Math.cos(a) * Hb * 1.02 };
    if (!st.popped && t >= 760) { st.popped = true; st.cork = { x: tip.x, y: tip.y, vx: Math.sin(a) * 16 * S, vy: -Math.cos(a) * 16 * S, r: 0 }; if (onEvent) onEvent('cork'); }
    // spray and pour from the neck
    if (st.popped && t < dur - 900) {
      const age = t - 760, n = age < 700 ? (st.rm ? 6 : 16) : (st.rm ? 2 : 5);
      for (let i = 0; i < n; i++) { const d = a + rand(-0.28, 0.28), sp = (age < 700 ? rand(9, 17) : rand(4, 8)) * S; st.sp.push({ x: tip.x, y: tip.y, vx: Math.sin(d) * sp, vy: -Math.cos(d) * sp, r: rand(2, 6) * S, life: 0, max: rand(700, 1300), foam: Math.random() < 0.55 }); }
    }
    if (st.popped && t < dur - 600) for (let i = 0; i < (st.rm ? 1 : 3); i++) st.bub.push({ x: rand(0, W), y: H + 10, r: rand(2.5, 9) * S, vy: rand(1.2, 3) * S, ph: rand(0, 6) });
    // bubbles
    g.save(); g.globalAlpha = I;
    for (const b of st.bub) {
      b.y -= b.vy * dt / 16; const x = b.x + Math.sin(t / 300 + b.ph) * 3 * S;
      g.strokeStyle = 'rgba(255,240,200,.75)'; g.lineWidth = Math.max(1, b.r * 0.18); g.beginPath(); g.arc(x, b.y, b.r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(255,245,215,.18)'; g.fill(); g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.22, 0, Math.PI * 2); g.fill();
    }
    g.restore(); st.bub = st.bub.filter(b => b.y > -20);
    // the bottle
    g.save(); g.globalAlpha = I; g.translate(bx, by + yOff); g.rotate(a);
    const w = Hb * 0.3, nw = Hb * 0.11;
    const body = g.createLinearGradient(-w / 2, 0, w / 2, 0);
    body.addColorStop(0, '#6b4b0c'); body.addColorStop(0.28, '#f7dc84'); body.addColorStop(0.45, '#d4a52a'); body.addColorStop(0.8, '#8a6414'); body.addColorStop(1, '#5a3d08');
    g.fillStyle = body; g.beginPath();
    g.moveTo(-w / 2, 0); g.lineTo(-w / 2, -Hb * 0.55); g.bezierCurveTo(-w / 2, -Hb * 0.7, -nw / 2, -Hb * 0.72, -nw / 2, -Hb * 0.8); g.lineTo(-nw / 2, -Hb);
    g.lineTo(nw / 2, -Hb); g.lineTo(nw / 2, -Hb * 0.8); g.bezierCurveTo(nw / 2, -Hb * 0.72, w / 2, -Hb * 0.7, w / 2, -Hb * 0.55); g.lineTo(w / 2, 0); g.closePath(); g.fill();
    const foil = g.createLinearGradient(-nw, 0, nw, 0); foil.addColorStop(0, '#a87b12'); foil.addColorStop(0.4, '#fff3c4'); foil.addColorStop(1, '#a87b12');
    g.fillStyle = foil; g.fillRect(-nw / 2 - 1, -Hb, nw + 2, Hb * 0.2);
    g.fillStyle = 'rgba(255,250,235,.95)'; g.fillRect(-w * 0.42, -Hb * 0.42, w * 0.84, Hb * 0.2);
    g.fillStyle = '#7a5a12'; g.font = `800 ${Hb * 0.06}px "Plus Jakarta Sans",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BRUT', 0, -Hb * 0.32);
    if (!st.popped) { g.fillStyle = '#d9b77a'; g.fillRect(-nw * 0.42, -Hb * 1.07, nw * 0.84, Hb * 0.08); }
    g.restore();
    // the cork flying away
    if (st.cork) { const c = st.cork; c.vy += 0.4 * S * dt / 16; c.x += c.vx * dt / 16; c.y += c.vy * dt / 16; c.r += 0.3 * dt / 16;
      g.save(); g.globalAlpha = I; g.translate(c.x, c.y); g.rotate(c.r); g.fillStyle = '#d9b77a'; g.fillRect(-Hb * 0.04, -Hb * 0.05, Hb * 0.08, Hb * 0.1); g.restore(); }
    // foam and champagne
    const foam = sprite('foam', [[0, 'rgba(255,255,250,1)'], [0.5, 'rgba(255,250,230,.75)'], [1, 'rgba(255,245,210,0)']], 24);
    const drop = sprite('drop', [[0, 'rgba(255,240,170,1)'], [0.5, 'rgba(240,195,70,.7)'], [1, 'rgba(220,170,40,0)']], 24);
    g.save();
    for (const p of st.sp) { p.life += dt; const k = p.life / p.max; if (k >= 1) continue; p.vy += 0.32 * S * dt / 16; p.vx *= 0.995; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16;
      g.globalAlpha = I * (1 - k); const r = p.r * (p.foam ? 1.6 + k : 1); g.drawImage(p.foam ? foam : drop, p.x - r, p.y - r, r * 2, r * 2); }
    g.restore(); st.sp = st.sp.filter(p => p.life < p.max && p.y < H + 30);
  }

  // ---------- egg: thrown at the screen, splats, then drips down the glass ----------
  function blob(cx, cy, R, seed) {
    const n = 16, r = rng(seed), pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = R * (0.7 + r() * 0.6) * (i % 4 === 0 ? 1.25 : 1); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.85]); }
    g.beginPath();
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; i ? g.quadraticCurveTo(p[0], p[1], m[0], m[1]) : g.moveTo(m[0], m[1]); }
    const p = pts[0], q = pts[1]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); g.closePath();
  }
  function egg(st, t, dt, I, dur) {
    const R = Math.min(W, H) * 0.2, P = { x: W * 0.5, y: H * 0.36 }, HIT = 380;
    if (!st.init) { st.init = 1; st.seed = Math.floor(rand(1, 1e6)); st.shell = []; st.drips = Array.from({ length: st.rm ? 3 : 6 }, (_, i) => ({ x: P.x + (i / ((st.rm ? 3 : 6) - 1) - 0.5) * R * 1.4 + rand(-8, 8) * S, w: rand(10, 20) * S, sp: rand(0.025, 0.06) * S, delay: rand(200, 1100), top: P.y + R * rand(0.3, 0.6) })); st.yolk = 0; }
    if (t < HIT) {
      const k = t / HIT, sc = 0.12 + 0.88 * k * k, x = W * 0.85 + (P.x - W * 0.85) * k, y = H * 0.95 + (P.y - H * 0.95) * k - Math.sin(k * Math.PI) * H * 0.12;
      g.save(); g.globalAlpha = I; g.translate(x, y); g.rotate(k * 7); g.scale(sc, sc);
      const eg = g.createRadialGradient(-R * 0.12, -R * 0.2, R * 0.05, 0, 0, R * 0.5); eg.addColorStop(0, '#fffaf0'); eg.addColorStop(1, '#e8d6b8');
      g.fillStyle = eg; g.beginPath(); g.ellipse(0, 0, R * 0.32, R * 0.42, 0, 0, Math.PI * 2); g.fill(); g.restore();
      return;
    }
    if (!st.hit) { st.hit = 1; if (onEvent) onEvent('splat'); for (let i = 0; i < 12; i++) { const a = rand(0, Math.PI * 2), sp = rand(4, 10) * S; st.shell.push({ x: P.x, y: P.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3 * S, r: rand(0, 6), s: rand(6, 14) * S }); } }
    const age = t - HIT, fade = clamp((dur - t) / 900, 0, 1), jolt = age < 160 ? Math.sin(age / 12) * 6 * S * (1 - age / 160) : 0;
    g.save(); g.globalAlpha = I * fade; g.translate(jolt, 0);
    const white = 'rgba(255,250,228,.72)';
    // drips running down
    for (const d of st.drips) {
      const len = Math.min(H * 0.35, Math.max(0, age - d.delay) * d.sp); if (len <= 0) continue;
      // a drip: narrower as it runs, with a fat drop at the end
      g.fillStyle = white; g.beginPath(); g.moveTo(d.x - d.w / 2, d.top); g.quadraticCurveTo(d.x - d.w * 0.2, d.top + len * 0.5, d.x - d.w * 0.22, d.top + len); g.arc(d.x, d.top + len, d.w * 0.36, Math.PI, 0, true); g.quadraticCurveTo(d.x + d.w * 0.2, d.top + len * 0.5, d.x + d.w / 2, d.top); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(d.x - d.w * 0.12, d.top + len - d.w * 0.05, d.w * 0.08, d.w * 0.14, 0, 0, Math.PI * 2); g.fill();
    }
    // the white
    g.fillStyle = white; blob(P.x, P.y, R * 0.95, st.seed); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2 * S; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.35)'; blob(P.x - R * 0.2, P.y - R * 0.25, R * 0.35, st.seed + 7); g.fill();
    // the yolk, slowly sliding down
    st.yolk += dt * 0.012 * S * (age > 600 ? 1 : 0);
    const yx = P.x + R * 0.08, yy = P.y + st.yolk, yr = R * 0.3;
    const yg = g.createRadialGradient(yx - yr * 0.35, yy - yr * 0.35, yr * 0.1, yx, yy, yr);
    yg.addColorStop(0, '#ffe066'); yg.addColorStop(0.6, '#fcb500'); yg.addColorStop(1, '#e88a00');
    g.fillStyle = yg; g.beginPath(); g.ellipse(yx, yy, yr, yr * (0.95 + Math.min(0.25, st.yolk / (R * 4))), 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(yx - yr * 0.35, yy - yr * 0.4, yr * 0.22, yr * 0.13, -0.5, 0, Math.PI * 2); g.fill();
    // shell bits
    g.fillStyle = '#f3e6cf';
    for (const b of st.shell) { b.vy += 0.5 * S * dt / 16; b.x += b.vx * dt / 16; b.y += b.vy * dt / 16; b.r += 0.15;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.beginPath(); g.moveTo(-b.s / 2, -b.s / 3); g.lineTo(b.s / 2, -b.s / 4); g.lineTo(b.s / 6, b.s / 2); g.closePath(); g.fill(); g.restore(); }
    g.restore();
  }

  // ---------- autumn leaves blowing across and tumbling down ----------
  const LEAF = ['#d9480f', '#f08c00', '#c92a2a', '#e8590c', '#fab005', '#a0522d', '#b5651d'];
  function leafPath(r, maple) {
    g.beginPath();
    if (maple) { for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r * (i === 0 || i === 10 ? 1 : i === 4 || i === 6 ? 0.75 : 0.95); i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } }
    else { g.moveTo(0, -r); g.quadraticCurveTo(r * 0.75, -r * 0.2, 0, r * 0.85); g.quadraticCurveTo(-r * 0.75, -r * 0.2, 0, -r); }
    g.closePath();
  }
  function leaves(st, t, dt, I, dur) {
    if (!st.l) { st.l = []; for (let i = 0; i < (st.rm ? 10 : 24); i++) st.l.push(newLeaf(true)); }
    function newLeaf(seed) { return { x: seed ? rand(-0.2, 1) * W : rand(-0.3, 0.9) * W, y: seed ? rand(-0.5, 0.2) * H : -30, r: rand(12, 22) * S, vy: rand(1.4, 2.4) * S, vx: rand(0.6, 1.6) * S, ph: rand(0, 6), rot: rand(0, 6), vr: rand(-0.04, 0.04), fl: rand(0, 6), vf: rand(0.04, 0.09), c: LEAF[Math.floor(Math.random() * LEAF.length)], maple: Math.random() < 0.55 }; }
    if (t < dur - 1300 && Math.random() < (st.rm ? 0.15 : 0.35)) st.l.push(newLeaf(false));
    g.save();
    for (const l of st.l) {
      const k = dt / 16; l.y += l.vy * k; l.x += (l.vx + Math.sin(t / 700 + l.ph) * 1.4 * S) * k; l.rot += l.vr * k; l.fl += l.vf * k;
      g.globalAlpha = I; g.save(); g.translate(l.x, l.y); g.rotate(l.rot); g.scale(Math.cos(l.fl), 1);
      const gr = g.createLinearGradient(-l.r, -l.r, l.r, l.r); gr.addColorStop(0, l.c); gr.addColorStop(1, shade(l.c, -0.3));
      g.fillStyle = gr; leafPath(l.r, l.maple); g.fill();
      g.strokeStyle = 'rgba(80,30,0,.45)'; g.lineWidth = Math.max(1, l.r * 0.07); g.beginPath(); g.moveTo(0, l.r * 1.1); g.lineTo(0, -l.r * 0.7); g.stroke();
      g.restore();
    }
    g.restore(); st.l = st.l.filter(l => l.y < H + 40 && l.x < W + 60);
  }

  // ---------- flying creatures: butterflies, dragonflies, bees ----------
  function flyer(st, n, make) { if (!st.fl) { st.fl = []; for (let i = 0; i < n; i++) st.fl.push(make(i)); } return st.fl; }
  function steer(f, dt, speed, turn) {
    const dx = f.tx - f.x, dy = f.ty - f.y, want = Math.atan2(dy, dx); let d = want - f.h; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    f.h += clamp(d, -turn, turn) * dt / 16; f.x += Math.cos(f.h) * speed * dt / 16; f.y += Math.sin(f.h) * speed * dt / 16;
    if (Math.hypot(dx, dy) < 30 * S) { f.tx = rand(0.08, 0.92) * W; f.ty = rand(0.1, 0.85) * H; }
  }
  const edgeStart = () => { const side = Math.floor(Math.random() * 4), f = Math.random(); return side === 0 ? [f * W, -40] : side === 1 ? [W + 40, f * H] : side === 2 ? [f * W, H + 40] : [-40, f * H]; };
  const BFLY = [['#ff922b', '#3b1d00'], ['#4dabf7', '#0b2545'], ['#f783ac', '#5f3dc4'], ['#ffd43b', '#e67700'], ['#69db7c', '#1e5631'], ['#b197fc', '#2b1c63']];
  function wing(r, up) {
    g.beginPath();
    if (up) { g.moveTo(0, 0); g.bezierCurveTo(r * 0.3, -r * 1.1, r * 1.35, -r * 1.05, r * 1.05, -r * 0.15); g.quadraticCurveTo(r * 0.6, r * 0.05, 0, 0); }
    else { g.moveTo(0, 0); g.bezierCurveTo(r * 0.9, r * 0.1, r * 0.95, r * 0.95, r * 0.35, r * 0.85); g.quadraticCurveTo(r * 0.05, r * 0.5, 0, 0); }
    g.closePath();
  }
  function butterflies(st, t, dt, I) {
    const fl = flyer(st, st.rm ? 5 : 10, i => { const [x, y] = edgeStart(); return { x, y, h: 0, tx: rand(0.15, 0.85) * W, ty: rand(0.15, 0.8) * H, r: rand(24, 36) * S, c: BFLY[i % BFLY.length], f: rand(0.011, 0.016), ph: rand(0, 6), sp: rand(1.6, 2.5) * S }; });
    g.save();
    for (const b of fl) {
      steer(b, dt, b.sp, 0.06); const bob = Math.sin(t / 160 + b.ph) * 3 * S;
      const flap = 0.2 + 0.8 * Math.abs(Math.sin(t * b.f * Math.PI + b.ph));
      g.globalAlpha = I; g.save(); g.translate(b.x, b.y + bob); g.rotate(b.h + Math.PI / 2);
      for (const side of [-1, 1]) {
        g.save(); g.scale(side * flap, 1);
        const gr = g.createRadialGradient(0, 0, b.r * 0.1, 0, 0, b.r * 1.3); gr.addColorStop(0, b.c[1]); gr.addColorStop(0.35, b.c[0]); gr.addColorStop(0.85, b.c[0]); gr.addColorStop(1, b.c[1]);
        g.fillStyle = gr; wing(b.r, true); g.fill(); wing(b.r * 0.8, false); g.fill();
        g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(b.r * 0.85, -b.r * 0.5, b.r * 0.1, 0, Math.PI * 2); g.arc(b.r * 0.55, -b.r * 0.75, b.r * 0.07, 0, Math.PI * 2); g.fill();
        g.restore();
      }
      g.fillStyle = '#1b1b1b'; g.beginPath(); g.ellipse(0, 0, b.r * 0.09, b.r * 0.6, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#1b1b1b'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -b.r * 0.55); g.lineTo(-b.r * 0.25, -b.r * 0.95); g.moveTo(0, -b.r * 0.55); g.lineTo(b.r * 0.25, -b.r * 0.95); g.stroke();
      g.restore();
    }
    g.restore();
  }
  function dragonflies(st, t, dt, I) {
    const fl = flyer(st, st.rm ? 3 : 6, i => { const [x, y] = edgeStart(); return { x, y, h: 0, tx: rand(0.15, 0.85) * W, ty: rand(0.15, 0.8) * H, L: rand(60, 80) * S, hover: 0, ph: rand(0, 6), c: i % 2 ? ['#0ca678', '#1098ad'] : ['#4263eb', '#15aabf'] }; });
    g.save();
    for (const d of fl) {
      // hover, then dart
      if (d.hover > 0) { d.hover -= dt; d.x += Math.sin(t / 60 + d.ph) * 0.4 * S; d.y += Math.cos(t / 75 + d.ph) * 0.4 * S; if (d.hover <= 0) { d.tx = rand(0.08, 0.92) * W; d.ty = rand(0.1, 0.85) * H; } }
      else { const dx = d.tx - d.x, dy = d.ty - d.y, dist = Math.hypot(dx, dy); const want = Math.atan2(dy, dx); let a = want - d.h; while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; d.h += clamp(a, -0.35, 0.35);
        const sp = Math.min(dist, 11 * S * dt / 16); d.x += Math.cos(d.h) * sp; d.y += Math.sin(d.h) * sp; if (dist < 6 * S) d.hover = rand(350, 900); }
      g.globalAlpha = I; g.save(); g.translate(d.x, d.y); g.rotate(d.h + Math.PI / 2);
      const L = d.L, buzz = Math.sin(t / 9 + d.ph);
      for (const [y, ang, len] of [[-L * 0.3, 0.25, 0.55], [-L * 0.2, -0.12, 0.5]]) for (const side of [-1, 1]) {
        for (const off of [-0.07, 0.07]) {
          g.save(); g.translate(0, y); g.rotate(side * (Math.PI / 2 - ang) + off * buzz); g.fillStyle = 'rgba(215,235,255,.28)'; g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8;
          g.beginPath(); g.ellipse(0, -L * len / 2, L * 0.07, L * len / 2, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore();
        }
      }
      const gr = g.createLinearGradient(0, -L * 0.45, 0, L * 0.55); gr.addColorStop(0, d.c[0]); gr.addColorStop(1, d.c[1]);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, -L * 0.25, L * 0.06, L * 0.13, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.roundRect(-L * 0.025, -L * 0.14, L * 0.05, L * 0.7, L * 0.025); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 6; i++) g.fillRect(-L * 0.025, -L * 0.05 + i * L * 0.1, L * 0.05, L * 0.012);
      g.fillStyle = d.c[0]; g.beginPath(); g.arc(-L * 0.045, -L * 0.4, L * 0.045, 0, Math.PI * 2); g.arc(L * 0.045, -L * 0.4, L * 0.045, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.restore();
  }
  function bees(st, t, dt, I) {
    const fl = flyer(st, st.rm ? 5 : 11, () => { const [x, y] = edgeStart(); return { x, y, h: 0, tx: rand(0.1, 0.9) * W, ty: rand(0.1, 0.85) * H, r: rand(12, 17) * S, ph: rand(0, 6), sp: rand(2.6, 3.8) * S }; });
    g.save();
    for (const b of fl) {
      steer(b, dt, b.sp, 0.14);
      const jx = Math.sin(t / 45 + b.ph) * 1.6 * S, jy = Math.cos(t / 37 + b.ph) * 1.6 * S;
      g.globalAlpha = I; g.save(); g.translate(b.x + jx, b.y + jy); g.rotate(b.h);
      const r = b.r, fl2 = Math.abs(Math.sin(t / 14 + b.ph));
      // wings, a blur of motion
      g.fillStyle = `rgba(230,245,255,${0.35 + 0.3 * fl2})`; g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 0.8;
      for (const side of [-1, 1]) { g.beginPath(); g.ellipse(-r * 0.1, side * r * 0.75, r * 0.55, r * (0.3 + 0.15 * fl2), side * 0.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
      // striped body
      g.save(); g.beginPath(); g.ellipse(0, 0, r, r * 0.68, 0, 0, Math.PI * 2); g.clip();
      g.fillStyle = '#ffc61a'; g.fillRect(-r, -r, r * 2, r * 2); g.fillStyle = '#1d1d1d';
      for (const x of [-0.55, -0.1, 0.35]) g.fillRect(x * r, -r, r * 0.24, r * 2);
      g.restore();
      g.fillStyle = '#1d1d1d'; g.beginPath(); g.arc(r * 0.95, 0, r * 0.42, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(-r * 0.95, -r * 0.12); g.lineTo(-r * 1.35, 0); g.lineTo(-r * 0.95, r * 0.12); g.fill();
      g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(r * 0.1, -r * 0.35, r * 0.45, r * 0.12, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    g.restore();
  }


  // ---------- soap bubbles: drift up, wobble, shimmer with rainbow colors, and pop ----------
  function bubbleSprite() {
    const k = 'soap'; if (sprites[k]) return sprites[k];
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), r = N / 2 - 2;
    // the thin film: clear in the middle, colored at the edge
    let gr = x.createRadialGradient(N / 2, N / 2, r * 0.6, N / 2, N / 2, r);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(210,235,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,.55)');
    x.fillStyle = gr; x.beginPath(); x.arc(N / 2, N / 2, r, 0, Math.PI * 2); x.fill();
    // rainbow sheen around the rim
    x.save(); x.beginPath(); x.arc(N / 2, N / 2, r, 0, Math.PI * 2); x.clip(); x.globalCompositeOperation = 'lighter';
    const hues = [['255,120,200', 0.3], ['120,220,255', 1.4], ['255,230,120', 2.6], ['150,255,180', 3.8], ['190,140,255', 5]];
    for (const [rgb, a] of hues) { const px = N / 2 + Math.cos(a) * r * 0.75, py = N / 2 + Math.sin(a) * r * 0.75, g2 = x.createRadialGradient(px, py, 0, px, py, r * 0.55);
      g2.addColorStop(0, `rgba(${rgb},.35)`); g2.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g2; x.fillRect(0, 0, N, N); }
    x.restore();
    x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.5; x.beginPath(); x.arc(N / 2, N / 2, r - 0.5, 0, Math.PI * 2); x.stroke();
    // window reflection and a small glint
    x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(N * 0.34, N * 0.3, r * 0.22, r * 0.11, -0.7, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(N * 0.68, N * 0.72, r * 0.06, 0, Math.PI * 2); x.fill();
    return (sprites[k] = c);
  }
  function bubbles(st, t, dt, I, dur) {
    if (!st.bb) { st.bb = []; st.pops = []; st.lastPop = 0; }
    const mk = seed => ({ x: rand(0.03, 0.97) * W, y: seed ? rand(0.4, 1.15) * H : H + rand(20, 60), r: rand(14, 42) * S, vy: rand(1.2, 2.5) * S, ph: rand(0, 6), wob: rand(0.03, 0.07), life: 0, max: rand(1800, 4800) });
    if (!st.seeded) { st.seeded = 1; for (let i = 0; i < (st.rm ? 8 : 18); i++) st.bb.push(mk(true)); }
    if (t < dur - 1500 && Math.random() < (st.rm ? 0.06 : 0.14)) st.bb.push(mk(false));
    const sp = bubbleSprite();
    g.save();
    for (const b of st.bb) {
      b.life += dt; b.y -= b.vy * dt / 16; const x = b.x + Math.sin(t / 700 + b.ph) * 12 * S;
      const sq = 1 + Math.sin(t * b.wob / 4 + b.ph) * 0.05;   // a gentle wobble
      if (b.life > b.max || t > dur - 500) {   // pop
        b.dead = true; st.pops.push({ x, y: b.y, r: b.r, age: 0 });
        if (onEvent && t - st.lastPop > 140) { st.lastPop = t; onEvent('bpop'); }
        continue;
      }
      g.globalAlpha = I; g.drawImage(sp, x - b.r * sq, b.y - b.r / sq, b.r * 2 * sq, b.r * 2 / sq);
    }
    // the pop: a quick ring and a few droplets
    for (const p of st.pops) {
      p.age += dt; const k = p.age / 220; if (k >= 1) continue;
      g.globalAlpha = I * (1 - k); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5 * S;
      g.setLineDash([3 * S, 5 * S]); g.beginPath(); g.arc(p.x, p.y, p.r * (1 + k * 0.5), 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(220,240,255,.9)';
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + p.r; g.beginPath(); g.arc(p.x + Math.cos(a) * p.r * (1 + k), p.y + Math.sin(a) * p.r * (1 + k) + k * 10 * S, 1.6 * S, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
    st.bb = st.bb.filter(b => !b.dead && b.y > -60); st.pops = st.pops.filter(p => p.age < 220);
  }

  // ======================= v50: fourteen more =======================
  const ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
  function heartPath(x, y, s) {   // a heart centred on x,y, about 2s wide
    g.beginPath(); g.moveTo(x, y + s * 0.95);
    g.bezierCurveTo(x - s * 1.25, y + s * 0.15, x - s * 1.05, y - s * 0.95, x, y - s * 0.38);
    g.bezierCurveTo(x + s * 1.05, y - s * 0.95, x + s * 1.25, y + s * 0.15, x, y + s * 0.95); g.closePath();
  }
  function fillHeart(x, y, s, a) {
    const gr = g.createRadialGradient(x - s * 0.35, y - s * 0.35, s * 0.1, x, y, s * 1.2);
    gr.addColorStop(0, '#ff8fa3'); gr.addColorStop(0.5, '#ef233c'); gr.addColorStop(1, '#a4161a');
    g.save(); g.globalAlpha *= a == null ? 1 : a; g.fillStyle = gr; heartPath(x, y, s); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(x - s * 0.45, y - s * 0.35, s * 0.18, s * 0.1, -0.6, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const jolt = (age, amt) => age >= 0 && age < 180 ? Math.sin(age / 14) * amt * S * (1 - age / 180) : 0;

  // ---------- tomatoes thrown at the screen ----------
  function tomatoSprite() {
    const k = 'tomato'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = c.height = 96; const x = c.getContext('2d');
    const gr = x.createRadialGradient(36, 38, 6, 48, 52, 42); gr.addColorStop(0, '#ff7a6b'); gr.addColorStop(0.55, '#e3271a'); gr.addColorStop(1, '#9d0f08');
    x.fillStyle = gr; x.beginPath(); x.ellipse(48, 52, 40, 36, 0, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(34, 38, 9, 5, -0.6, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#2f8a2f'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 5 : 15; x.lineTo(48 + Math.cos(a) * r, 18 + Math.sin(a) * r * 0.6); } x.closePath(); x.fill();
    x.fillStyle = '#1e5e1e'; x.fillRect(46, 8, 4, 10);
    return (sprites[k] = c);
  }
  function tomatoes(st, t, dt, I, dur) {
    if (!st.th) st.th = [120, 700, 1250, 1750, 2200].slice(0, st.rm ? 2 : 5).map(at => ({ at, x: rand(0.22, 0.78) * W, y: rand(0.2, 0.68) * H, sx: rand(0, 1) < 0.5 ? -0.1 * W : 1.1 * W, seed: Math.floor(rand(1, 1e6)), hit: false, drips: [] }));
    const fade = clamp((dur - t) / 900, 0, 1), FLY = 330;
    let shake = 0; for (const s of st.th) if (s.hit) shake += jolt(t - s.at - FLY, 7);
    g.save(); g.translate(shake, 0); g.globalAlpha = I * fade;
    for (const s of st.th) {
      const age = t - s.at; if (age < 0) continue;
      const R = Math.min(W, H) * 0.11;
      if (age < FLY) {
        const k = age / FLY, sc = 0.25 + 0.75 * k * k, x = s.sx + (s.x - s.sx) * k, y = H * 1.05 + (s.y - H * 1.05) * k - Math.sin(k * Math.PI) * H * 0.18;
        g.save(); g.translate(x, y); g.rotate(k * 9); const sp = tomatoSprite(); g.drawImage(sp, -R * sc, -R * sc, R * 2 * sc, R * 2 * sc); g.restore();
        continue;
      }
      if (!s.hit) { s.hit = true; if (onEvent) onEvent('splat'); const r = rng(s.seed); for (let i = 0; i < 4; i++) s.drips.push({ dx: (r() - 0.5) * R * 1.4, w: (6 + r() * 9) * S, sp: (0.03 + r() * 0.04) * S, delay: 100 + r() * 700 }); }
      const a2 = age - FLY;
      // juice running down
      g.fillStyle = 'rgba(190,20,12,.85)';
      for (const d of s.drips) { const len = Math.min(H * 0.3, Math.max(0, a2 - d.delay) * d.sp); if (len <= 0) continue;
        const x = s.x + d.dx, top = s.y + R * 0.3; g.beginPath(); g.moveTo(x - d.w / 2, top); g.quadraticCurveTo(x - d.w * 0.2, top + len * 0.5, x - d.w * 0.25, top + len); g.arc(x, top + len, d.w * 0.4, Math.PI, 0, true); g.quadraticCurveTo(x + d.w * 0.2, top + len * 0.5, x + d.w / 2, top); g.fill(); }
      // the splat, with pulp and seeds
      const sc = Math.min(1, 0.55 + a2 / 120 * 0.45);
      g.fillStyle = 'rgba(205,28,18,.92)'; blob(s.x, s.y, R * 1.25 * sc, s.seed); g.fill();
      g.fillStyle = 'rgba(240,70,50,.9)'; blob(s.x + R * 0.1, s.y - R * 0.1, R * 0.7 * sc, s.seed + 3); g.fill();
      const r = rng(s.seed + 9);
      for (let i = 0; i < 14; i++) { const a = r() * Math.PI * 2, d = r() * R * 1.1 * sc; g.fillStyle = 'rgba(255,230,140,.9)'; g.beginPath(); g.ellipse(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 2.4 * S, 1.5 * S, a, 0, Math.PI * 2); g.fill(); }
      for (let i = 0; i < 8; i++) { const a = r() * Math.PI * 2, d = R * (1.3 + r() * 0.9) * sc; g.fillStyle = 'rgba(205,28,18,.9)'; g.beginPath(); g.arc(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, (2 + r() * 5) * S, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(s.x - R * 0.35, s.y - R * 0.4, R * 0.25, R * 0.1, -0.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  // ---------- a big round face with its mouth zipped shut ----------
  function zip(st, t, dt, I) {
    const R = Math.min(W, H) * 0.3, cx = W / 2, cy = H * 0.42, s = pop(t);
    if (!st.z && t > 520) { st.z = 1; if (onEvent) onEvent('zipper'); }
    g.save(); g.globalAlpha = I; g.translate(cx, cy); g.scale(s, s);
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30 * S; g.shadowOffsetY = 10 * S;
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R); gr.addColorStop(0, '#ffe680'); gr.addColorStop(0.7, '#ffc928'); gr.addColorStop(1, '#f0a400');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill(); g.shadowColor = 'transparent';
    // eyes, looking a little sideways
    const look = Math.sin(t / 500) * R * 0.03;
    g.fillStyle = '#4a2c00'; for (const ex of [-0.34, 0.34]) { g.beginPath(); g.ellipse(ex * R + look, -R * 0.2, R * 0.085, R * 0.13, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#7a4a00'; g.lineWidth = R * 0.04; g.lineCap = 'round';
    for (const ex of [-1, 1]) { g.beginPath(); g.moveTo(ex * R * 0.48, -R * 0.42); g.quadraticCurveTo(ex * R * 0.32, -R * 0.5, ex * R * 0.18, -R * 0.44); g.stroke(); }
    // the zipper: teeth close behind the slider as it moves across
    const zx0 = -R * 0.5, zx1 = R * 0.5, zy = R * 0.33, k = ease((t - 520) / 800), sx = zx0 + (zx1 - zx0) * k;
    g.fillStyle = '#5a3200'; g.beginPath(); g.ellipse((sx + zx1) / 2, zy, Math.max(1, (zx1 - sx) / 2), R * 0.07 * (1 - k * 0.6), 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8c8f96'; g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(zx0, zy); g.lineTo(zx1, zy); g.stroke();
    for (let x = zx0; x <= zx1; x += R * 0.06) { const closed = x < sx; g.fillStyle = '#b7bac2'; g.fillRect(x - R * 0.018, zy - R * (closed ? 0.035 : 0.06), R * 0.036, R * (closed ? 0.07 : 0.035)); if (!closed) g.fillRect(x - R * 0.018, zy + R * 0.025, R * 0.036, R * 0.035); }
    g.fillStyle = '#d6d8de'; g.strokeStyle = '#6d7078'; g.lineWidth = R * 0.012;
    g.beginPath(); g.roundRect(sx - R * 0.05, zy - R * 0.06, R * 0.1, R * 0.12, R * 0.02); g.fill(); g.stroke();
    g.beginPath(); g.roundRect(sx - R * 0.03, zy + R * 0.05, R * 0.06, R * 0.16, R * 0.03); g.fill(); g.stroke();
    g.restore();
  }

  // ---------- BOO all over the screen ----------
  function boo(st, t, dt, I, dur) {
    if (!st.w) st.w = [];
    g.fillStyle = `rgba(20,10,10,${0.35 * I})`; g.fillRect(0, 0, W, H);
    if (t < dur - 900 && (!st.last || t - st.last > (st.rm ? 380 : 140))) { st.last = t; st.w.push({ x: rand(0.1, 0.9) * W, y: rand(0.1, 0.85) * H, s: rand(26, 78) * S, r: rand(-0.35, 0.35), t0: t, o: Math.floor(rand(2, 5)), red: Math.random() < 0.35 }); }
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const w of st.w) {
      const age = t - w.t0, sc = age < 200 ? 0.4 + 0.6 * ease(age / 200) * 1.08 : 1, a = I * clamp(1 - (age - 1400) / 600, 0, 1);
      if (a <= 0) continue;
      g.save(); g.translate(w.x, w.y + Math.sin(age / 120) * 2 * S); g.rotate(w.r); g.scale(sc, sc); g.globalAlpha = a;
      g.font = `900 ${w.s}px "Plus Jakarta Sans",system-ui,sans-serif`;
      const word = TXT.boo + 'O'.repeat(w.o - 2);
      g.lineWidth = w.s * 0.14; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(word, 0, 0);
      g.fillStyle = w.red ? '#ff4d4d' : '#ffffff'; g.fillText(word, 0, 0); g.restore();
    }
    g.restore(); st.w = st.w.filter(w => t - w.t0 < 2000);
  }

  // ---------- a big pulsing heart ----------
  const BEATS = [300, 550, 1250, 1500, 2200, 2450, 3150, 3400, 4100, 4350];
  function heartbeat(st, t, dt, I) {
    let p = 0; for (const b of BEATS) { const d = (t - b) / 90; if (d > -1 && d < 4) p = Math.max(p, d < 0 ? 1 + d : Math.exp(-d)); }
    const R = Math.min(W, H) * 0.22 * (1 + p * 0.14) * pop(t);
    vignette('255,40,80', (0.35 + p * 0.25) * I);
    g.save(); g.globalAlpha = I; g.globalCompositeOperation = 'lighter';
    const gl = g.createRadialGradient(W / 2, H * 0.42, R * 0.2, W / 2, H * 0.42, R * 2.4); gl.addColorStop(0, `rgba(255,60,90,${0.35 + p * 0.35})`); gl.addColorStop(1, 'rgba(255,60,90,0)');
    g.fillStyle = gl; g.fillRect(0, 0, W, H); g.restore();
    g.save(); g.globalAlpha = I; g.shadowColor = 'rgba(160,0,30,.5)'; g.shadowBlur = 30 * S; fillHeart(W / 2, H * 0.42, R); g.restore();
    if (p > 0.85 && !st.rm) { g.save(); g.globalAlpha = I * (p - 0.85) * 4; g.strokeStyle = 'rgba(255,180,190,.8)'; g.lineWidth = 3 * S; heartPath(W / 2, H * 0.42, R * 1.25); g.stroke(); g.restore(); }
  }

  // ---------- a heart that blooms into roses ----------
  function roseSprite() {
    const k = 'rose'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64);
    x.fillStyle = '#2d7a33'; for (const a of [-0.5, 2.2]) { x.save(); x.rotate(a); x.beginPath(); x.ellipse(0, 46, 12, 26, 0, 0, Math.PI * 2); x.fill(); x.restore(); }
    for (let ring = 0; ring < 4; ring++) {
      const n = 6 - ring, r = 46 - ring * 10;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ring * 0.6, gr = x.createRadialGradient(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, 2, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.75);
        gr.addColorStop(0, ['#ff4d6d', '#e5383b', '#c9184a', '#a4133c'][ring]); gr.addColorStop(1, ['#a4133c', '#800f2f', '#590d22', '#3d0814'][ring]);
        x.fillStyle = gr; x.beginPath(); x.ellipse(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.55, r * 0.42, a, 0, Math.PI * 2); x.fill();
      }
    }
    x.strokeStyle = 'rgba(60,0,15,.6)'; x.lineWidth = 2.5; x.beginPath(); for (let a = 0; a < 9; a += 0.2) { const r = 2 + a * 1.6; a ? x.lineTo(Math.cos(a) * r, Math.sin(a) * r) : x.moveTo(r, 0); } x.stroke();
    return (sprites[k] = c);
  }
  function roses(st, t, dt, I, dur) {
    const cx = W / 2, cy = H * 0.42, R = Math.min(W, H) * 0.2, BLOOM = 950;
    vignette('255,60,110', 0.35 * I);
    if (t < BLOOM + 300) { const k = t < BLOOM ? 1 : 1 - (t - BLOOM) / 300, s = R * pop(t) * (t < BLOOM ? 1 + Math.sin(t / 90) * 0.03 : 1 + (t - BLOOM) / 300 * 0.5); g.save(); g.globalAlpha = I; fillHeart(cx, cy, s, k); g.restore(); }
    if (t >= BLOOM && !st.r) {
      st.r = []; if (onEvent) onEvent('bloom');
      const n = st.rm ? 10 : 22;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + rand(-0.15, 0.15), sp = rand(4, 9) * S; st.r.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2 * S, r: rand(22, 40) * S, rot: rand(0, 6), vr: rand(-0.05, 0.05), petal: false }); }
      for (let i = 0; i < (st.rm ? 10 : 30); i++) { const a = rand(0, Math.PI * 2), sp = rand(2, 7) * S; st.r.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(5, 9) * S, rot: rand(0, 6), vr: rand(-0.1, 0.1), petal: true }); }
    }
    if (!st.r) return;
    const sp = roseSprite();
    g.save(); g.globalAlpha = I;
    for (const p of st.r) {
      const k = dt / 16; p.vx *= Math.pow(0.95, k); p.vy = p.vy * Math.pow(0.95, k) + 0.08 * S * k; p.x += (p.vx + (p.petal ? Math.sin(t / 300 + p.rot) * 0.8 * S : 0)) * k; p.y += p.vy * k; p.rot += p.vr * k;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot);
      if (p.petal) { g.fillStyle = '#d00036'; g.beginPath(); g.ellipse(0, 0, p.r * 0.6, p.r, 0, 0, Math.PI * 2); g.fill(); }
      else g.drawImage(sp, -p.r, -p.r, p.r * 2, p.r * 2);
      g.restore();
    }
    g.restore();
  }

  // ---------- a cherub flies in and shoots a heart-tipped arrow ----------
  function drawCherub(x, y, s, t, drawn) {
    g.save(); g.translate(x, y); g.scale(s, s);
    const flap = Math.sin(t / 70);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.strokeStyle = 'rgba(200,210,230,1)'; g.lineWidth = 1.5;
    for (const side of [-1, 1]) { g.save(); g.translate(side * 6, -8); g.rotate(side * (0.5 + flap * 0.35)); g.beginPath(); g.ellipse(side * 18, -8, 20, 11, side * 0.4, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(side * 13, 2, 14, 8, side * 0.6, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); }
    const skin = g.createRadialGradient(-4, -24, 2, 0, -20, 20); skin.addColorStop(0, '#ffe4d1'); skin.addColorStop(1, '#f5b994');
    g.fillStyle = skin; g.beginPath(); g.ellipse(0, 8, 13, 16, 0, 0, Math.PI * 2); g.fill();          // body
    g.beginPath(); g.arc(0, -20, 15, 0, Math.PI * 2); g.fill();                                          // head
    g.fillStyle = '#f6c945'; for (const [hx, hy] of [[-12, -30], [-6, -34], [1, -35], [8, -33], [13, -28], [-14, -22], [14, -21]]) { g.beginPath(); g.arc(hx, hy, 5, 0, Math.PI * 2); g.fill(); }   // curls
    g.fillStyle = '#3a2a20'; g.beginPath(); g.arc(-5, -20, 1.8, 0, Math.PI * 2); g.arc(5, -20, 1.8, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,120,130,.55)'; g.beginPath(); g.arc(-9, -15, 3, 0, Math.PI * 2); g.arc(9, -15, 3, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#a0522d'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, -13, 4, 0.2, Math.PI - 0.2); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(0, 16, 12, 7, 0, 0, Math.PI); g.fill();                 // little cloth
    // the bow, held out in front
    g.strokeStyle = '#8b5a2b'; g.lineWidth = 3; g.beginPath(); g.arc(22, 2, 22, -1.15, 1.15); g.stroke();
    const pull = drawn ? 10 : 0;
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(22 + Math.cos(-1.15) * 22, 2 + Math.sin(-1.15) * 22); g.lineTo(31 - pull, 2); g.lineTo(22 + Math.cos(1.15) * 22, 2 + Math.sin(1.15) * 22); g.stroke();
    if (drawn) drawArrow(31 - pull, 2, 0, 1);
    g.restore();
  }
  function drawArrow(x, y, ang, s) {
    g.save(); g.translate(x, y); g.rotate(ang); g.scale(s, s);
    g.strokeStyle = '#c8a26a'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(46, 0); g.stroke();
    g.fillStyle = '#ff4d6d'; g.beginPath(); g.moveTo(58, 0); g.bezierCurveTo(52, -7, 44, -6, 46, 0); g.bezierCurveTo(44, 6, 52, 7, 58, 0); g.fill();
    g.fillStyle = '#ffd6e0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-8, -6); g.lineTo(6, 0); g.lineTo(-8, 6); g.closePath(); g.fill();
    g.restore();
  }
  function cupid(st, t, dt, I, dur) {
    const sc = Math.min(W, H) / 200, hx = W * 0.74, hy = H * 0.36, SHOT = 1250, FLY = 380;
    vignette('255,120,170', 0.3 * I);
    const cx = -60 * sc + (W * 0.22 + 60 * sc) * ease(t / 600), cy = H * 0.42 + Math.sin(t / 260) * 8 * S;
    // the target heart
    if (t > 700) {
      const hit = t > SHOT + FLY, hs = Math.min(W, H) * 0.1 * pop(t - 700) * (1 + Math.sin(t / 110) * 0.05);
      if (!hit) { g.save(); g.globalAlpha = I; fillHeart(hx, hy, hs); g.restore(); }
      else {
        if (!st.burst) { st.burst = []; if (onEvent) onEvent('ding'); for (let i = 0; i < (st.rm ? 8 : 18); i++) { const a = rand(0, Math.PI * 2), sp = rand(2, 7) * S; st.burst.push({ x: hx, y: hy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2 * S, s: rand(8, 18) * S }); } }
        g.save(); g.globalAlpha = I; fillHeart(hx, hy, hs * (1 + Math.min(0.25, (t - SHOT - FLY) / 600))); g.restore();
        for (const b of st.burst) { b.vy += 0.12 * S * dt / 16; b.x += b.vx * dt / 16; b.y += b.vy * dt / 16; g.save(); g.globalAlpha = I * clamp(1 - (t - SHOT - FLY) / 1800, 0, 1); fillHeart(b.x, b.y, b.s); g.restore(); }
      }
    }
    if (t > SHOT && !st.tw) { st.tw = 1; if (onEvent) onEvent('twang'); }
    if (t > SHOT && t < SHOT + FLY) { const k = (t - SHOT) / FLY, ax = cx + 31 * sc + (hx - cx - 80 * sc) * k, ay = cy + 2 * sc + (hy - cy) * k - Math.sin(k * Math.PI) * 20 * S; g.save(); g.globalAlpha = I; drawArrow(ax, ay, Math.atan2(hy - cy, hx - cx) - 0.25 + k * 0.5, sc); g.restore(); }
    if (t > SHOT + FLY) { g.save(); g.globalAlpha = I; drawArrow(hx - 52 * sc, hy, Math.atan2(hy - cy, hx - cx), sc); g.restore(); }
    g.save(); g.globalAlpha = I * clamp((dur - 500 - t) / 500 + 1, 0, 1); drawCherub(cx + Math.max(0, t - 2600) * 0.5 * S, cy - Math.max(0, t - 2600) * 0.2 * S, sc, t, t > 850 && t < SHOT); g.restore();
  }

  // ---------- the screen cracks ----------
  function crack(st, t, dt, I, dur) {
    if (!st.c) {
      const cx = W * rand(0.38, 0.62), cy = H * rand(0.3, 0.5), r = rng(Math.floor(rand(1, 1e6))), lines = [], n = st.rm ? 8 : 14, maxR = Math.hypot(W, H);
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2 + (r() - 0.5) * 0.35, pts = [[cx, cy]]; let a = a0, d = 0;
        while (d < maxR) { d += (18 + r() * 34) * S; a += (r() - 0.5) * 0.35; pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d]); }
        lines.push(pts);
        if (r() < 0.6) { const from = pts[2 + Math.floor(r() * 3)], b = a0 + (r() < 0.5 ? 0.6 : -0.6), bp = [from]; let dd = 0, aa = b; while (dd < maxR * 0.4) { dd += (14 + r() * 26) * S; aa += (r() - 0.5) * 0.4; bp.push([from[0] + Math.cos(aa) * dd, from[1] + Math.sin(aa) * dd]); } lines.push(bp); }
      }
      // rings joining the spokes, like a spider's web
      const rings = [0.08, 0.17, 0.3].map(f => f * Math.min(W, H));
      st.c = { cx, cy, lines, rings, n, jit: Array.from({ length: n * 3 }, () => r()) };
      if (onEvent) onEvent('crack');
    }
    const c = st.c, grow = ease(t / 140) * Math.hypot(W, H), fade = clamp((dur - t) / 800, 0, 1);
    g.save(); g.globalAlpha = I * fade; g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(0, 0, W, H);
    const draw = (col, w, off) => {
      g.strokeStyle = col; g.lineWidth = w;
      for (const pts of c.lines) { g.beginPath(); let started = false; for (const [x, y] of pts) { if (Math.hypot(x - c.cx, y - c.cy) > grow) break; started ? g.lineTo(x + off, y + off) : g.moveTo(x + off, y + off); started = true; } g.stroke(); }
      for (let ri = 0; ri < c.rings.length; ri++) { const rr = c.rings[ri]; if (rr > grow) continue; g.beginPath(); for (let i = 0; i <= c.n; i++) { const a = i / c.n * Math.PI * 2, j = 1 + (c.jit[ri * c.n + (i % c.n)] - 0.5) * 0.3; const x = c.cx + Math.cos(a) * rr * j + off, y = c.cy + Math.sin(a) * rr * j + off; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
    };
    draw('rgba(0,0,0,.45)', 2.6 * S, 1.2 * S); draw('rgba(255,255,255,.92)', 1.4 * S, 0);
    // the impact point: a crushed white star
    const gr = g.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, 26 * S); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(c.cx, c.cy, 26 * S, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  // ---------- mind blown: a brain swells, shakes and explodes ----------
  function brainSprite() {
    const k = 'brain'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = 200; c.height = 160; const x = c.getContext('2d');
    const gr = x.createRadialGradient(80, 60, 10, 100, 80, 100); gr.addColorStop(0, '#ffc2d1'); gr.addColorStop(0.6, '#ff8fab'); gr.addColorStop(1, '#e05780');
    x.fillStyle = gr; x.beginPath();
    for (const [cx, cy, r] of [[55, 70, 42], [85, 48, 40], [120, 46, 40], [150, 66, 40], [140, 100, 38], [100, 108, 40], [62, 100, 36]]) { x.moveTo(cx + r, cy); x.arc(cx, cy, r, 0, Math.PI * 2); }
    x.fill();
    x.strokeStyle = 'rgba(160,30,70,.55)'; x.lineWidth = 3.2; x.lineCap = 'round';
    x.beginPath(); x.moveTo(102, 22); x.bezierCurveTo(96, 50, 108, 80, 100, 138); x.stroke();
    // folds: soft curved grooves spread evenly over both halves
    x.lineWidth = 2.6;
    for (const [cx, cy, r] of [[55, 70, 42], [85, 48, 40], [120, 46, 40], [150, 66, 40], [140, 100, 38], [100, 108, 40], [62, 100, 36]]) {
      for (const [a0, len, rr] of [[0.6, 1.6, 0.55], [2.8, 1.4, 0.4], [4.4, 1.2, 0.7]]) { x.beginPath(); x.arc(cx, cy, r * rr, a0, a0 + len); x.stroke(); }
    }
    return (sprites[k] = c);
  }
  function brain(st, t, dt, I, dur) {
    const BOOM = 1500, cx = W / 2, cy = H * 0.42, w = Math.min(W, H) * 0.55;
    if (t < BOOM) {
      const k = t / BOOM, sh = Math.sin(t / (40 - k * 25)) * k * 8 * S, sw = 1 + k * 0.25 + Math.sin(t / 60) * 0.03 * k;
      g.save(); g.globalAlpha = I; g.translate(cx + sh, cy); g.scale(sw * pop(t), sw * pop(t)); g.drawImage(brainSprite(), -w / 2, -w * 0.4, w, w * 0.8); g.restore();
      if (k > 0.5) { g.save(); g.globalAlpha = I * (k - 0.5); g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.4; g.fillRect(cx + Math.cos(a) * w * 0.55 * sw, cy + Math.sin(a) * w * 0.5 * sw, 3 * S, 9 * S); } g.restore(); }
      return;
    }
    if (!st.p) {
      st.p = []; if (onEvent) onEvent('bang'); st.flash = 1;
      const cols = ['#ff8fab', '#ffc2d1', '#e05780', '#ffd166', '#ffffff'];
      for (let i = 0; i < (st.rm ? 50 : 140); i++) { const a = rand(0, Math.PI * 2), sp = rand(3, 15) * S; st.p.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3 * S, r: rand(2, 8) * S, c: cols[i % cols.length], life: 0, max: rand(900, 1800) }); }
      st.smoke = Array.from({ length: 14 }, (_, i) => ({ a: i / 14 * Math.PI * 2, r: rand(0.8, 1.2) }));
    }
    const age = t - BOOM;
    // a ring of smoke and a rising mushroom puff
    const sm = sprite('smoke', [[0, 'rgba(235,235,240,.75)'], [0.6, 'rgba(200,200,210,.35)'], [1, 'rgba(180,180,190,0)']], 64);
    g.save(); g.globalAlpha = I * clamp(1 - age / (dur - BOOM), 0, 1);
    const ring = Math.min(W, H) * 0.12 + age * 0.12 * S;
    for (const s of st.smoke) { const rr = ring * s.r, x = cx + Math.cos(s.a) * rr, y = cy + Math.sin(s.a) * rr * 0.5 - age * 0.03 * S, z = (40 + age * 0.04) * S; g.drawImage(sm, x - z, y - z, z * 2, z * 2); }
    const up = Math.min(age * 0.09 * S, H * 0.25), z2 = (60 + age * 0.05) * S; g.drawImage(sm, cx - z2, cy - up - z2, z2 * 2, z2 * 2);
    g.restore();
    g.save();
    for (const p of st.p) { p.life += dt; const k = p.life / p.max; if (k >= 1) continue; p.vy += 0.25 * S * dt / 16; p.vx *= 0.99; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16; g.globalAlpha = I * (1 - k); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill(); }
    g.restore();
    if (st.flash > 0) { g.fillStyle = `rgba(255,240,245,${st.flash * 0.6})`; g.fillRect(0, 0, W, H); st.flash = Math.max(0, st.flash - dt / 300); }
  }

  // ---------- a giant check mark stamped on as a seal of approval ----------
  function check(st, t, dt, I) {
    const R = Math.min(W, H) * 0.3, cx = W / 2, cy = H * 0.42, SLAM = 230;
    const k = clamp(t / SLAM, 0, 1), sc = 2.6 - 1.6 * k * k;
    if (t >= SLAM && !st.s) { st.s = 1; if (onEvent) onEvent('stamp'); }
    const shake = jolt(t - SLAM, 9);
    if (t >= SLAM) {   // shock ring
      const a = clamp(1 - (t - SLAM) / 600, 0, 1); g.save(); g.globalAlpha = I * a; g.strokeStyle = 'rgba(60,220,120,.8)'; g.lineWidth = 6 * S * a; g.beginPath(); g.arc(cx, cy, R * (1 + (t - SLAM) / 600 * 0.8), 0, Math.PI * 2); g.stroke(); g.restore();
    }
    g.save(); g.globalAlpha = I * (t < SLAM ? 0.6 + 0.4 * k : 1); g.translate(cx + shake, cy); g.rotate(-0.12); g.scale(sc, sc);
    // the stamp: a ring with an inky, slightly rough edge, and a bold check
    g.strokeStyle = '#17b26a'; g.lineWidth = R * 0.07; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
    g.lineWidth = R * 0.02; g.beginPath(); g.arc(0, 0, R * 0.86, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(23,178,106,.12)'; g.beginPath(); g.arc(0, 0, R * 0.84, 0, Math.PI * 2); g.fill();
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#17b26a'; g.lineWidth = R * 0.2;
    g.beginPath(); g.moveTo(-R * 0.45, R * 0.02); g.lineTo(-R * 0.12, R * 0.34); g.lineTo(R * 0.52, -R * 0.36); g.stroke();
    // ink speckle, so it looks stamped rather than drawn
    if (!st.spk) { const r = rng(42); st.spk = Array.from({ length: 70 }, () => [(r() - 0.5) * 2.2, (r() - 0.5) * 2.2, r()]); }
    g.fillStyle = 'rgba(255,255,255,.35)'; for (const [x, y, s] of st.spk) if (Math.hypot(x, y) < 1.05) { g.beginPath(); g.arc(x * R, y * R, (1 + s * 2.5) * S, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }

  // ---------- gentle rain clouds ----------
  function rain(st, t, dt, I, dur) {
    if (!st.cl) { st.cl = []; for (let i = 0; i < 6; i++) st.cl.push({ x: rand(-0.3, 1) * W, y: rand(-0.08, 0.1) * H, s: rand(0.9, 1.5) * S, v: rand(0.05, 0.15) * S }); st.dr = []; st.rip = []; }
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgba(60,75,100,${0.6 * I})`); gr.addColorStop(1, `rgba(70,90,120,${0.3 * I})`);
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const cs = cloudSprite(); g.save(); g.globalAlpha = I;
    for (const c of st.cl) { c.x += c.v * dt / 16; const w = 512 * c.s * 0.9, h = 256 * c.s * 0.9; g.drawImage(cs, c.x - w * 0.2, c.y - h * 0.3, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = I * 0.25; g.drawImage(cs, c.x - w * 0.2, c.y - h * 0.3, w, h); g.globalCompositeOperation = 'source-over'; g.globalAlpha = I; }
    g.restore();
    if (t < dur - 700) for (let i = 0; i < (st.rm ? 2 : 6); i++) st.dr.push({ x: rand(0, W), y: rand(H * 0.1, H * 0.25), l: rand(12, 20) * S, v: rand(9, 13) * S, end: H - rand(0, 0.15) * H });
    g.save(); g.strokeStyle = 'rgba(200,220,245,.5)'; g.lineWidth = Math.max(1, S * 0.9); g.globalAlpha = I; g.beginPath();
    for (const d of st.dr) { d.y += d.v * dt / 16; if (d.y > d.end) { d.dead = true; if (Math.random() < 0.5) st.rip.push({ x: d.x, y: d.end, age: 0 }); continue; } g.moveTo(d.x, d.y); g.lineTo(d.x, d.y - d.l); }
    g.stroke(); g.strokeStyle = 'rgba(200,220,245,.6)'; g.lineWidth = 1.2 * S;
    for (const r of st.rip) { r.age += dt; const k = r.age / 600; if (k >= 1) continue; g.globalAlpha = I * (1 - k); g.beginPath(); g.ellipse(r.x, r.y, k * 14 * S, k * 4 * S, 0, 0, Math.PI * 2); g.stroke(); }
    g.restore(); st.dr = st.dr.filter(d => !d.dead); st.rip = st.rip.filter(r => r.age < 600);
  }

  // ---------- an asteroid shower ----------
  function rock(seed) {
    const key = 'rock' + seed; if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = rng(seed + 11);
    const gr = x.createRadialGradient(24, 24, 4, 32, 32, 30); gr.addColorStop(0, '#9b8b7a'); gr.addColorStop(1, '#4a3f36');
    x.fillStyle = gr; x.beginPath(); for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, rr = 20 + r() * 9; i ? x.lineTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr) : x.moveTo(32 + Math.cos(a) * rr, 32 + Math.sin(a) * rr); } x.closePath(); x.fill();
    x.fillStyle = 'rgba(40,30,25,.5)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(20 + r() * 24, 20 + r() * 24, 2 + r() * 4, 0, Math.PI * 2); x.fill(); }
    return (sprites[key] = c);
  }
  function asteroids(st, t, dt, I, dur) {
    if (!st.a) { st.a = []; st.fx = []; st.bang = 0; }
    g.fillStyle = `rgba(8,6,20,${0.55 * I})`; g.fillRect(0, 0, W, H);
    if (t < dur - 1000 && (!st.last || t - st.last > (st.rm ? 420 : 170))) {
      st.last = t; const big = Math.random() < 0.25;
      st.a.push({ x: rand(0.2, 1.3) * W, y: -40, vx: -rand(5, 8) * S, vy: rand(8, 12) * S, r: (big ? rand(26, 40) : rand(10, 22)) * S, rot: rand(0, 6), vr: rand(-0.06, 0.06), seed: Math.floor(rand(0, 6)), end: H * rand(0.75, 1.05), trail: [] });
      if (onEvent && big) onEvent('whoosh');
    }
    const fl = sprite('ember', [[0, 'rgba(255,240,180,1)'], [0.4, 'rgba(255,150,40,.8)'], [1, 'rgba(255,80,0,0)']], 16);
    g.save();
    for (const a of st.a) {
      a.x += a.vx * dt / 16; a.y += a.vy * dt / 16; a.rot += a.vr * dt / 16;
      a.trail.push([a.x, a.y]); if (a.trail.length > 14) a.trail.shift();
      if (a.y > a.end) { a.dead = true; st.fx.push({ x: a.x, y: a.end, r: a.r, age: 0 }); if (a.r > 24 * S && t - st.bang > 300) { st.bang = t; if (onEvent) onEvent('thud'); } continue; }
      g.globalCompositeOperation = 'lighter';
      a.trail.forEach(([x, y], i) => { const k = i / a.trail.length; g.globalAlpha = I * k * 0.8; const z = a.r * (0.6 + k * 1.2); g.drawImage(fl, x - z, y - z, z * 2, z * 2); });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = I;
      g.save(); g.translate(a.x, a.y); g.rotate(a.rot); g.drawImage(rock(a.seed), -a.r, -a.r, a.r * 2, a.r * 2); g.restore();
    }
    for (const f of st.fx) { f.age += dt; const k = f.age / 500; if (k >= 1) continue; g.globalCompositeOperation = 'lighter'; g.globalAlpha = I * (1 - k); const z = f.r * (1.5 + k * 3); g.drawImage(fl, f.x - z, f.y - z, z * 2, z * 2); }
    g.restore(); st.a = st.a.filter(a => !a.dead); st.fx = st.fx.filter(f => f.age < 500);
  }

  // ---------- an eye, welling up and crying ----------
  function tears(st, t, dt, I, dur) {
    const cx = W / 2, cy = H * 0.36, R = Math.min(W, H) * 0.32, s = pop(t);
    vignette('60,110,200', 0.4 * I);
    if (!st.d) { st.d = []; st.next = 700; st.spl = []; }
    // blink once
    const bl = t > 2300 && t < 2500 ? Math.sin((t - 2300) / 200 * Math.PI) : 0;
    g.save(); g.globalAlpha = I; g.translate(cx, cy); g.scale(s, s);
    const eye = () => { g.beginPath(); g.moveTo(-R, 0); g.quadraticCurveTo(0, -R * 0.75 * (1 - bl), R, 0); g.quadraticCurveTo(0, R * 0.62 * (1 - bl * 0.9), -R, 0); g.closePath(); };
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24 * S; g.fillStyle = '#fdfdfd'; eye(); g.fill(); g.shadowColor = 'transparent';
    g.save(); eye(); g.clip();
    const ir = R * 0.36, look = Math.sin(t / 700) * R * 0.04, ig = g.createRadialGradient(look, 0, ir * 0.2, look, 0, ir);
    ig.addColorStop(0, '#6aa9d8'); ig.addColorStop(0.7, '#2f6e9e'); ig.addColorStop(1, '#173f5f');
    g.fillStyle = ig; g.beginPath(); g.arc(look, 0, ir, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0b1a26'; g.beginPath(); g.arc(look, 0, ir * 0.42, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(look - ir * 0.3, -ir * 0.3, ir * 0.16, 0, Math.PI * 2); g.fill();
    // the tears pooling along the lower lid
    const well = clamp(t / 900, 0, 1); g.fillStyle = `rgba(160,210,255,${0.45 * well})`; g.beginPath(); g.ellipse(0, R * 0.42, R * 0.85, R * 0.1 * well, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = '#3b2a20'; g.lineWidth = R * 0.05; g.lineCap = 'round'; eye(); g.stroke();
    for (let i = -3; i <= 3; i++) { const x = i * R * 0.22, y = -R * 0.36 * (1 - bl) - Math.cos(i * 0.35) * R * 0.02; g.beginPath(); g.moveTo(x, y); g.lineTo(x * 1.15, y - R * 0.16); g.stroke(); }
    g.restore();
    // drops roll off and fall
    if (t > st.next && t < dur - 900) { st.next = t + rand(350, 650); const side = Math.random() < 0.5 ? -1 : 1; st.d.push({ x: cx + side * R * rand(0.35, 0.75) * s, y: cy + R * 0.42 * s, vy: 0, r: rand(13, 19) * S }); if (onEvent) onEvent('drip'); }
    g.save(); g.globalAlpha = I;
    for (const d of st.d) {
      d.vy += 0.35 * S * dt / 16; d.y += d.vy * dt / 16;
      if (d.y > H - 20 * S) { d.dead = true; st.spl.push({ x: d.x, y: H - 20 * S, age: 0 }); continue; }
      const gr = g.createRadialGradient(d.x - d.r * 0.3, d.y - d.r * 0.2, 1, d.x, d.y, d.r * 1.2); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.4, 'rgba(150,205,255,.85)'); gr.addColorStop(1, 'rgba(70,140,220,.7)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(d.x, d.y - d.r * 2); g.quadraticCurveTo(d.x + d.r, d.y - d.r * 0.2, d.x, d.y + d.r); g.quadraticCurveTo(d.x - d.r, d.y - d.r * 0.2, d.x, d.y - d.r * 2); g.fill();
    }
    g.strokeStyle = 'rgba(150,205,255,.8)'; g.lineWidth = 1.5 * S;
    for (const p of st.spl) { p.age += dt; const k = p.age / 400; if (k >= 1) continue; g.globalAlpha = I * (1 - k); g.beginPath(); g.ellipse(p.x, p.y, k * 18 * S, k * 5 * S, 0, 0, Math.PI * 2); g.stroke(); }
    g.restore(); st.d = st.d.filter(d => !d.dead); st.spl = st.spl.filter(p => p.age < 400);
  }

  // ---------- money: bills from a money gun, and bills raining down ----------
  function billSprite() {
    const k = 'bill'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = 132; c.height = 60; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 132, 60); gr.addColorStop(0, '#9fd39a'); gr.addColorStop(1, '#5c9a5a');
    x.fillStyle = gr; x.beginPath(); x.roundRect(1, 1, 130, 58, 4); x.fill();
    x.strokeStyle = '#2f6b3a'; x.lineWidth = 2; x.beginPath(); x.roundRect(6, 6, 120, 48, 3); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.ellipse(66, 30, 20, 17, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = '#2f6b3a'; x.lineWidth = 1.5; x.stroke();
    x.fillStyle = '#1f4d28'; x.font = '900 24px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('$', 66, 31);
    x.font = '800 11px system-ui,sans-serif'; x.fillText('$', 16, 16); x.fillText('$', 116, 44);
    return (sprites[k] = c);
  }
  function flyBills(st, t, dt, I) {
    const sp = billSprite();
    g.save();
    for (const b of st.b) {
      const k = dt / 16; b.vx *= Math.pow(b.drag, k); b.vy = b.vy * Math.pow(b.drag, k) + 0.18 * S * k; if (b.vy > 2.6 * S) b.vy = 2.6 * S;
      b.x += (b.vx + (b.vy > 1 ? Math.sin(t / 260 + b.ph) * 1.4 * S : 0)) * k; b.y += b.vy * k; b.rot += b.vr * k; b.fl += b.vf * k;
      g.globalAlpha = I; g.save(); g.translate(b.x, b.y); g.rotate(b.rot); g.scale(1, Math.cos(b.fl)); g.drawImage(sp, -b.w / 2, -b.w * 0.23, b.w, b.w * 0.46); g.restore();
    }
    g.restore(); st.b = st.b.filter(b => b.y < H + 60);
  }
  function moneygun(st, t, dt, I, dur) {
    if (!st.b) { st.b = []; st.side = Math.random() < 0.5 ? -1 : 1; }
    const left = st.side < 0, gx = left ? W * 0.16 : W * 0.84, gy = H * 0.84, ang = left ? -1.05 : -Math.PI + 1.05, sc = Math.min(W, H) / 230;
    const firing = t > 350 && t < dur - 1400, nx = gx + Math.cos(ang) * 70 * sc, ny = gy + Math.sin(ang) * 70 * sc;
    if (firing && (!st.last || t - st.last > (st.rm ? 120 : 45))) {
      st.last = t; const a = ang + rand(-0.22, 0.22), v = rand(13, 20) * S;
      st.b.push({ x: nx, y: ny, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: rand(44, 60) * S, rot: a + Math.PI / 2, vr: rand(-0.15, 0.15), fl: rand(0, 6), vf: rand(0.1, 0.25), ph: rand(0, 6), drag: 0.97 });
      if (onEvent && (!st.snd || t - st.snd > 160)) { st.snd = t; onEvent('brrt'); }
    }
    flyBills(st, t, dt, I);
    // the money gun
    g.save(); g.globalAlpha = I * clamp((dur - 400 - t) / 400 + 1, 0, 1); g.translate(gx, gy); g.rotate(ang); g.scale(sc, sc);
    const recoil = firing ? Math.sin(t / 20) * 2 : 0; g.translate(-recoil, 0);
    g.fillStyle = '#1e1f24'; g.beginPath(); g.roundRect(-40, -18, 112, 36, 10); g.fill();
    g.fillStyle = '#ff9f1c'; g.beginPath(); g.roundRect(-30, -14, 70, 28, 7); g.fill();
    g.fillStyle = '#1e1f24'; g.beginPath(); g.roundRect(58, -12, 22, 24, 4); g.fill();
    g.fillStyle = '#66b85f'; g.fillRect(-26, -10, 62, 6);
    g.fillStyle = '#1e1f24'; g.save(); g.rotate(0.35); g.beginPath(); g.roundRect(-30, 10, 26, 54, 8); g.fill(); g.restore();
    g.restore();
  }
  function money(st, t, dt, I, dur) {
    if (!st.b) { st.b = []; for (let i = 0; i < (st.rm ? 10 : 22); i++) st.b.push(newBill(true)); }
    function newBill(seed) { return { x: rand(-0.05, 1.05) * W, y: seed ? rand(-0.6, 0.1) * H : -40, vx: rand(-0.5, 0.5) * S, vy: rand(1, 2.4) * S, w: rand(46, 64) * S, rot: rand(-0.6, 0.6), vr: rand(-0.03, 0.03), fl: rand(0, 6), vf: rand(0.03, 0.08), ph: rand(0, 6), drag: 0.99 }; }
    if (t < dur - 1400 && Math.random() < (st.rm ? 0.12 : 0.3)) st.b.push(newBill(false));
    if (!st.k && t > 200) { st.k = 1; if (onEvent) onEvent('kaching'); }
    flyBills(st, t, dt, I);
  }

  // ======================= v55: thirty-eight more =======================
  // Some reactions move the video itself a little (a shake, a squeeze, a wobble); this is cleared when they end.
  let stageEl = null;
  function warp(tf) { if (!stageEl) stageEl = document.getElementById('stage'); if (stageEl) stageEl.style.transform = tf || ''; }
  const shake2 = (age, amt, len) => { len = len || 300; return age >= 0 && age < len ? [Math.sin(age / 11) * amt * S * (1 - age / len), Math.cos(age / 15) * amt * 0.7 * S * (1 - age / len)] : [0, 0]; };
  const M = () => Math.min(W, H);
  const FONT = (w, px) => `${w} ${px}px "Plus Jakarta Sans",system-ui,sans-serif`;
  function star4(x, y, len, wd, rot, col) {
    g.fillStyle = col || '#fff'; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = rot + k * Math.PI / 4, r = k % 2 ? wd : (k % 4 ? len * 0.6 : len); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  function twinkles(st, n, area, t, I, col) {   // little four-point sparkles that come and go
    if (!st.tw) { const r = rng(7 + n); st.tw = Array.from({ length: n }, () => ({ x: r(), y: r(), p: r() * 6, s: 0.6 + r() * 0.8 })); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const s of st.tw) { const k = Math.pow(Math.max(0, Math.sin(t / 260 + s.p * 3)), 6); if (k < 0.05) continue;
      g.globalAlpha = I * k; star4(area[0] + s.x * area[2], area[1] + s.y * area[3], 11 * S * s.s * (0.5 + k), 2 * S, t / 900, col); }
    g.restore();
  }
  function puffs(st, dt, I, col) {   // dust or smoke puffs that grow and fade
    if (!st.pf) return; const k = dt / 16;
    g.save();
    for (const p of st.pf) { p.x += p.vx * k; p.y += p.vy * k; p.vx *= 0.96; p.vy *= 0.96; p.r += p.gr * k; p.a -= p.fd * k;
      if (p.a <= 0) continue; g.globalAlpha = I * p.a; g.fillStyle = col || p.c || 'rgba(200,190,175,1)'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.restore(); st.pf = st.pf.filter(p => p.a > 0);
  }
  function addPuffs(st, x, y, n, spread, c) { st.pf = st.pf || []; for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), v = rand(0.5, 2.5) * S * spread; st.pf.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 0.6 * S, r: rand(6, 14) * S, gr: rand(0.3, 0.8) * S, a: rand(0.4, 0.7), fd: rand(0.008, 0.016), c }); } }
  const SKIN = ['#ffd9b3', '#f2b98a', '#d99a6c'];
  function skinFill(x0, y0, x1, y1) { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, SKIN[0]); gr.addColorStop(0.55, SKIN[1]); gr.addColorStop(1, SKIN[2]); return gr; }
  function roundFace(R, c0, c1, c2) {   // a glossy round face
    const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R); gr.addColorStop(0, c0); gr.addColorStop(0.7, c1); gr.addColorStop(1, c2);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.ellipse(-R * 0.38, -R * 0.55, R * 0.3, R * 0.14, -0.5, 0, 7); g.fill();
  }

  // ---------- mic drop: a microphone falls, bounces with a thud and the screen shakes ----------
  function drawMic(L) {
    const r = L * 0.2;
    // handle
    const hg = g.createLinearGradient(-L * 0.09, 0, L * 0.09, 0); hg.addColorStop(0, '#111'); hg.addColorStop(0.45, '#4a4d55'); hg.addColorStop(1, '#0b0b0d');
    g.fillStyle = hg; g.beginPath(); g.moveTo(-L * 0.085, -L * 0.2); g.lineTo(L * 0.085, -L * 0.2); g.lineTo(L * 0.05, L * 0.55); g.quadraticCurveTo(0, L * 0.6, -L * 0.05, L * 0.55); g.closePath(); g.fill();
    g.fillStyle = '#c9a227'; g.fillRect(-L * 0.095, -L * 0.24, L * 0.19, L * 0.06);
    // the grille ball
    const bg = g.createRadialGradient(-r * 0.35, -L * 0.38 - r * 0.35, r * 0.1, 0, -L * 0.38, r); bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.45, '#b9bec7'); bg.addColorStop(1, '#5d626c');
    g.fillStyle = bg; g.beginPath(); g.arc(0, -L * 0.38, r, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(0, -L * 0.38, r, 0, 7); g.clip(); g.strokeStyle = 'rgba(40,44,52,.45)'; g.lineWidth = Math.max(1, r * 0.04);
    for (let i = -6; i <= 6; i++) { g.beginPath(); g.moveTo(-r, -L * 0.38 + i * r * 0.17 - r); g.lineTo(r, -L * 0.38 + i * r * 0.17 + r); g.stroke(); g.beginPath(); g.moveTo(-r, -L * 0.38 + i * r * 0.17 + r); g.lineTo(r, -L * 0.38 + i * r * 0.17 - r); g.stroke(); }
    g.restore();
    g.strokeStyle = '#8b9099'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, -L * 0.38, r * 0.97, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  }
  function micdrop(st, t, dt, I, dur) {
    const L = M() * 0.42, floor = H * 0.88, x = W * 0.5;
    // fall, then two smaller bounces; it tips over onto its side as it lands
    const T1 = 650, hops = [[T1, 360, 0.16], [T1 + 360, 220, 0.05]];
    let y, rot;
    const yRest = floor - L * 0.12;
    if (t < T1) { const k = t / T1; y = -L + (yRest + L) * k * k; rot = -0.15 + k * 0.1; }
    else { y = yRest; for (const [a, d, h] of hops) if (t >= a && t < a + d) { const k = (t - a) / d; y = yRest - Math.sin(k * Math.PI) * H * h; } rot = -0.05 - 1.5 * ease((t - T1) / 600); }
    for (const [a, , h] of [[T1, 0, 1], ...hops.slice(1)]) if (t >= a && !(st['h' + a])) { st['h' + a] = 1; if (onEvent) onEvent(h === 1 ? 'thud' : 'tap'); addPuffs(st, x, floor, h === 1 ? 14 : 6, 1.4); }
    const [sx, sy] = shake2(t - T1, 14, 420); warp(t > T1 && t < T1 + 420 ? `translate(${sx}px,${sy}px)` : '');
    // a spotlight on the stage floor
    g.save(); g.globalAlpha = I * 0.8; const sp = g.createRadialGradient(x, floor, 0, x, floor, L * 1.2); sp.addColorStop(0, 'rgba(255,240,200,.35)'); sp.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = sp; g.beginPath(); g.ellipse(x, floor, L * 1.2, L * 0.25, 0, 0, 7); g.fill(); g.restore();
    puffs(st, dt, I);
    g.save(); g.globalAlpha = I; g.translate(x + sx, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 20 * S; drawMic(L); g.restore();
    if (t > T1 + 500) { const a = I * clamp((t - T1 - 500) / 300, 0, 1); g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.textBaseline = 'middle';
      const fs = M() * 0.12; g.font = FONT(900, fs); g.lineWidth = fs * 0.12; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineJoin = 'round'; g.strokeText(TXT.micdrop, W / 2, H * 0.3); g.fillStyle = '#ffd23f'; g.fillText(TXT.micdrop, W / 2, H * 0.3); g.restore(); }
  }

  // ---------- facepalm: a giant cartoon hand slaps over the screen ----------
  function drawHand(w) {   // an open hand, palm toward you, fingers up; w = palm width
    const fill = skinFill(-w, -w, w, w * 1.4);
    g.fillStyle = fill; g.strokeStyle = 'rgba(120,70,40,.55)'; g.lineWidth = w * 0.025; g.lineJoin = 'round';
    const F = [[-0.36, 0.95, -0.08], [-0.12, 1.1, -0.02], [0.12, 1.05, 0.03], [0.34, 0.85, 0.1]];
    for (const [fx, len, a] of F) { g.save(); g.translate(fx * w, -w * 0.3); g.rotate(a); g.beginPath(); g.roundRect(-w * 0.11, -len * w, w * 0.22, len * w + w * 0.2, w * 0.11); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(120,70,40,.3)'; for (const k of [0.35, 0.65]) { g.beginPath(); g.moveTo(-w * 0.07, -len * w * k); g.lineTo(w * 0.07, -len * w * k); g.stroke(); } g.restore(); g.strokeStyle = 'rgba(120,70,40,.55)'; }
    g.save(); g.translate(-w * 0.5, w * 0.15); g.rotate(-0.75); g.beginPath(); g.roundRect(-w * 0.12, -w * 0.62, w * 0.25, w * 0.75, w * 0.12); g.fill(); g.stroke(); g.restore();
    g.beginPath(); g.roundRect(-w * 0.5, -w * 0.4, w, w * 1.05, w * 0.3); g.fill(); g.stroke();
    g.fillRect(-w * 0.32, w * 0.6, w * 0.64, w * 0.8);
    g.strokeStyle = 'rgba(150,85,50,.35)'; g.lineWidth = w * 0.02;
    g.beginPath(); g.moveTo(-w * 0.35, -w * 0.05); g.quadraticCurveTo(0, w * 0.1, w * 0.4, -w * 0.15); g.stroke();
    g.beginPath(); g.moveTo(-w * 0.3, w * 0.2); g.quadraticCurveTo(-w * 0.05, w * 0.05, -w * 0.15, w * 0.5); g.stroke();
  }
  function facepalm(st, t, dt, I, dur) {
    const w = Math.min(W * 0.62, H * 0.42), HIT = 260, out = dur - 900;
    const k = t < HIT ? ease(t / HIT) : 1, k2 = t > out ? ease((t - out) / 700) : 0;
    const y = H + w * 1.6 - (H + w * 1.6 - H * 0.55) * k + (H * 0.55 + w * 1.4) * k2 + (t > HIT ? (t - HIT) * 0.004 * S : 0);
    if (t >= HIT && !st.s) { st.s = 1; if (onEvent) onEvent('slap'); }
    const [sx, sy] = shake2(t - HIT, 12, 300); warp(t > HIT && t < HIT + 300 ? `translate(${sx}px,${sy}px) rotate(${sx * 0.05}deg)` : '');
    if (t > HIT && t < HIT + 380) {   // impact lines
      const a = 1 - (t - HIT) / 380; g.save(); g.globalAlpha = I * a; g.strokeStyle = '#fff'; g.lineWidth = 5 * S; g.lineCap = 'round';
      for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI * 2, r0 = w * 1.25, r1 = r0 + w * 0.35 * a; g.beginPath(); g.moveTo(W / 2 + Math.cos(an) * r0, H * 0.42 + Math.sin(an) * r0); g.lineTo(W / 2 + Math.cos(an) * r1, H * 0.42 + Math.sin(an) * r1); g.stroke(); }
      g.restore();
    }
    g.save(); g.globalAlpha = I; g.translate(W / 2 + sx, y); g.rotate(-0.08); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30 * S; drawHand(w); g.restore();
  }

  // ---------- cringe: the screen squeezes in and shivers ----------
  function cringe(st, t, dt, I, dur) {
    const k = clamp(t / 260, 0, 1) * clamp((dur - 300 - t) / 400, 0, 1), sh = Math.sin(t / 18) * 3 * k;
    warp(`translate(${sh}px,0) scale(${1 - 0.1 * k},${1 + 0.03 * k})`);
    // side "shiver" marks
    g.save(); g.globalAlpha = I; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4 * S; g.lineCap = 'round';
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) { const x = W / 2 + side * (W * 0.42 - i * 12 * S) + Math.sin(t / 25 + i) * 3 * S, y = H * 0.45;
      g.beginPath(); g.arc(x - side * 40 * S, y, 40 * S + i * 10 * S, side > 0 ? -0.6 : Math.PI - 0.6, side > 0 ? 0.6 : Math.PI + 0.6); g.stroke(); }
    g.restore();
    // a grimacing face, gritting its teeth
    const R = M() * 0.16, s = pop(t);
    g.save(); g.globalAlpha = I; g.translate(W / 2 + Math.sin(t / 20) * 2 * S, H * 0.2); g.scale(s, s);
    roundFace(R, '#fff2a8', '#ffd23f', '#f2a900');
    g.fillStyle = '#4a2c00'; for (const ex of [-0.33, 0.33]) { g.beginPath(); g.ellipse(ex * R, -R * 0.18, R * 0.09, R * 0.13, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#4a2c00'; g.lineWidth = R * 0.06; g.lineCap = 'round';
    for (const ex of [-1, 1]) { g.beginPath(); g.moveTo(ex * R * 0.48, -R * 0.38); g.lineTo(ex * R * 0.18, -R * 0.46); g.stroke(); }
    g.fillStyle = '#fff'; g.strokeStyle = '#4a2c00'; g.lineWidth = R * 0.045; g.beginPath(); g.roundRect(-R * 0.55, R * 0.18, R * 1.1, R * 0.36, R * 0.14); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-R * 0.55, R * 0.36); g.lineTo(R * 0.55, R * 0.36); for (let i = -2; i <= 2; i++) { g.moveTo(i * R * 0.2, R * 0.18); g.lineTo(i * R * 0.2, R * 0.54); } g.stroke();
    g.fillStyle = 'rgba(120,200,255,.9)'; g.beginPath(); g.moveTo(R * 0.72, -R * 0.55); g.quadraticCurveTo(R * 0.92, -R * 0.2, R * 0.72, -R * 0.12); g.quadraticCurveTo(R * 0.55, -R * 0.2, R * 0.72, -R * 0.55); g.fill();
    g.restore();
  }

  // ---------- laughing so hard: HA HA HA bouncing everywhere, the screen wobbles ----------
  function lol(st, t, dt, I, dur) {
    if (!st.w) st.w = [];
    const k = dt / 16, wob = clamp(t / 300, 0, 1) * clamp((dur - 300 - t) / 500, 0, 1);
    warp(`rotate(${Math.sin(t / 110) * 2.2 * wob}deg) translateY(${Math.abs(Math.sin(t / 90)) * -6 * wob}px)`);
    if (t < dur - 1200 && (!st.last || t - st.last > (st.rm ? 320 : 120))) {
      st.last = t; const big = Math.random() < 0.3;
      st.w.push({ x: rand(0.08, 0.92) * W, y: -30 * S, vx: rand(-2, 2) * S, vy: rand(0, 2) * S, s: (big ? rand(56, 80) : rand(30, 52)) * S, r: rand(-0.4, 0.4), vr: rand(-0.03, 0.03), c: ['#ffd23f', '#ff9f1c', '#ffffff', '#ff6b9a'][Math.floor(rand(0, 4))], txt: Math.random() < 0.25 ? TXT.haha : TXT.ha });
    }
    g.save(); g.globalAlpha = I; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (const w of st.w) {
      w.vy += 0.45 * S * k; w.x += w.vx * k; w.y += w.vy * k; w.r += w.vr * k;
      if (w.y > H - w.s * 0.5) { w.y = H - w.s * 0.5; w.vy *= -0.62; w.vr = rand(-0.06, 0.06); } w.r = clamp(w.r, -0.6, 0.6);
      if (w.x < w.s || w.x > W - w.s) w.vx *= -1;
      g.save(); g.translate(w.x, w.y); g.rotate(w.r); g.font = FONT(900, w.s);
      g.lineWidth = w.s * 0.14; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(w.txt, 0, 0); g.fillStyle = w.c; g.fillText(w.txt, 0, 0); g.restore();
    }
    g.restore();
  }

  // ---------- jaw drop: eyes pop, then a big cartoon jaw drops off the bottom ----------
  function jawdrop(st, t, dt, I, dur) {
    const R = M() * 0.15;
    // eyes popping out
    const ps = t < 200 ? ease(t / 200) * 1.25 : 1 + 0.25 * Math.exp(-(t - 200) / 140) * Math.cos((t - 200) / 40);
    g.save(); g.globalAlpha = I; g.translate(W / 2, H * 0.28);
    for (const ex of [-1, 1]) { g.save(); g.translate(ex * R * 1.15, 0); g.scale(ps, ps);
      g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = R * 0.06; g.beginPath(); g.ellipse(0, 0, R, R * 1.15, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#222'; g.beginPath(); g.arc(ex * R * 0.08, R * 0.12, R * 0.32, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex * R * 0.08 - R * 0.1, R * 0.02, R * 0.09, 0, 7); g.fill(); g.restore(); }
    g.restore();
    // the jaw: rises into view, hangs, then drops away
    const jw = Math.min(W * 0.7, H * 0.5), jh = jw * 0.6, DROP = 900;
    let y = H - jh * 0.9 * ease(t / 350);
    if (t > DROP) { const k = (t - DROP) / 1000; y += k * k * H * 1.6; if (!st.w) { st.w = 1; if (onEvent) onEvent('slidedown'); } }
    if (t > DROP + 800 && !st.c) { st.c = 1; if (onEvent) onEvent('thud'); }
    const [sx, sy] = shake2(t - DROP - 800, 10, 300); warp(t > DROP + 800 && t < DROP + 1100 ? `translate(${sx}px,${sy}px)` : '');
    g.save(); g.globalAlpha = I; g.translate(W / 2, y); g.rotate(t > DROP ? Math.sin((t - DROP) / 120) * 0.08 : 0);
    g.fillStyle = skinFill(-jw / 2, 0, jw / 2, jh); g.strokeStyle = 'rgba(110,60,30,.6)'; g.lineWidth = 4 * S;
    g.beginPath(); g.moveTo(-jw / 2, 0); g.quadraticCurveTo(-jw / 2, jh, 0, jh); g.quadraticCurveTo(jw / 2, jh, jw / 2, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#5a0f1b'; g.beginPath(); g.moveTo(-jw * 0.42, jh * 0.05); g.quadraticCurveTo(-jw * 0.4, jh * 0.7, 0, jh * 0.72); g.quadraticCurveTo(jw * 0.4, jh * 0.7, jw * 0.42, jh * 0.05); g.closePath(); g.fill();
    g.fillStyle = '#e8577a'; g.beginPath(); g.ellipse(0, jh * 0.45, jw * 0.25, jh * 0.18, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(150,30,60,.6)'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(0, jh * 0.32); g.lineTo(0, jh * 0.55); g.stroke();
    g.fillStyle = '#fbfbf5'; g.strokeStyle = '#bbb'; g.lineWidth = 1.5 * S;
    for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8, x = -jw * 0.4 + u * jw * 0.8, yy = jh * (0.05 + Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.12); g.beginPath(); g.roundRect(x - jw * 0.045, yy, jw * 0.09, jh * 0.13, [2, 2, 8, 8]); g.fill(); g.stroke(); }
    g.restore();
  }

  // ---------- spit take: a spray of water across the screen, then drips ----------
  function spittake(st, t, dt, I, dur) {
    const k = dt / 16;
    if (!st.d) { st.d = []; st.side = Math.random() < 0.5 ? -1 : 1; const n = st.rm ? 40 : 110;
      for (let i = 0; i < n; i++) { const a = rand(-0.7, 0.7), v = rand(0.4, 1); st.d.push({ at: rand(0, 260), a, v, z: 0, x: 0, y: 0, r: rand(3, 13) * S, stuck: false, dr: rand(0, 1) < 0.3 ? rand(0.4, 1.4) * S : 0 }); } }
    if (t > 20 && !st.s) { st.s = 1; if (onEvent) onEvent('pfft'); }
    const ox = st.side < 0 ? -W * 0.05 : W * 1.05, oy = H * 0.62;
    g.save(); g.globalAlpha = I;
    for (const d of st.d) {
      const age = t - d.at; if (age < 0) continue;
      if (!d.stuck) { const p = clamp(age / 360, 0, 1); d.x = ox + (-st.side) * (W * 0.25 + W * 0.85 * d.v) * p * Math.cos(d.a * 0.6); d.y = oy + Math.sin(d.a) * H * 0.5 * p - Math.sin(p * Math.PI) * H * 0.12; d.z = p; if (p >= 1) d.stuck = true; }
      else if (d.dr) { d.y += d.dr * k; d.len = (d.len || 0) + d.dr * k; }
      const r = d.r * (0.3 + 0.7 * d.z);
      if (d.len) { g.fillStyle = 'rgba(190,225,255,.45)'; g.fillRect(d.x - r * 0.35, d.y - d.len, r * 0.7, d.len); }
      const gr = g.createRadialGradient(d.x - r * 0.3, d.y - r * 0.3, r * 0.1, d.x, d.y, r); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.5, 'rgba(200,230,255,.45)'); gr.addColorStop(1, 'rgba(120,170,220,.6)');
      g.fillStyle = gr; g.beginPath(); g.arc(d.x, d.y, r, 0, 7); g.fill();
    }
    g.restore();
  }

  // ---------- sus: a magnifying glass looks around, then a spotlight lands on them ----------
  function sus(st, t, dt, I, dur) {
    const R = M() * 0.16, SPOT = 1900;
    if (t < SPOT + 300) {
      const u = t / 600, x = W / 2 + Math.sin(u * 1.3) * W * 0.28 * (1 - clamp((t - SPOT + 600) / 600, 0, 1)), y = H * 0.42 + Math.sin(u * 2.1) * H * 0.18 * (1 - clamp((t - SPOT + 600) / 600, 0, 1));
      g.save(); g.globalAlpha = I * clamp((SPOT + 300 - t) / 300, 0, 1); g.translate(x, y);
      g.save(); g.rotate(0.8); g.fillStyle = '#5b3a1e'; g.beginPath(); g.roundRect(R * 0.95, -R * 0.13, R * 1.3, R * 0.26, R * 0.12); g.fill(); g.restore();
      g.fillStyle = 'rgba(190,225,255,.18)'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.strokeStyle = '#2b2f36'; g.lineWidth = R * 0.14; g.stroke(); g.strokeStyle = '#9aa1ab'; g.lineWidth = R * 0.05; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = R * 0.07; g.lineCap = 'round'; g.beginPath(); g.arc(0, 0, R * 0.7, 3.6, 4.4); g.stroke();
      g.restore();
    }
    if (t > SPOT - 200) {
      const k = ease((t - SPOT + 200) / 500), r = M() * (1.4 - 1.0 * k), a = I * 0.78 * k;
      g.save(); g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.rect(0, 0, W, H); g.moveTo(W / 2 + r, H * 0.4); g.arc(W / 2, H * 0.4, r, 0, Math.PI * 2, true); g.fill('evenodd');
      const halo = g.createRadialGradient(W / 2, H * 0.4, r * 0.85, W / 2, H * 0.4, r * 1.05); halo.addColorStop(0, 'rgba(0,0,0,0)'); halo.addColorStop(1, `rgba(0,0,0,${a})`);
      g.fillStyle = halo; g.beginPath(); g.arc(W / 2, H * 0.4, r * 1.05, 0, 7); g.fill();
      g.globalAlpha = I * k; g.textAlign = 'center'; g.textBaseline = 'middle'; const fs = M() * 0.1; g.font = FONT(900, fs);
      g.fillStyle = '#ff4d4d'; g.fillText(TXT.sus, W / 2, Math.min(H * 0.86, H * 0.4 + r + fs)); g.restore();
    }
  }

  // ---------- crown: a gold crown drops onto the screen with a choir ----------
  function rays(cx, cy, R, t, I, rgb) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(cx, cy); g.rotate(t / 3000);
    for (let i = 0; i < 14; i++) { g.rotate(Math.PI / 7); const gr = g.createLinearGradient(0, 0, R, 0); gr.addColorStop(0, `rgba(${rgb},${0.28 * I})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(R, -R * 0.09); g.lineTo(R, R * 0.09); g.closePath(); g.fill(); }
    g.restore();
  }
  const goldGrad = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.35, '#f5c518'); gr.addColorStop(0.7, '#c98b00'); gr.addColorStop(1, '#8a5a00'); return gr; };
  function crown(st, t, dt, I, dur) {
    const w = M() * 0.5, h = w * 0.55, LAND = 520, cy = H * 0.3;
    const y = t < LAND ? -h + (cy + h) * ease(t / LAND) : cy - Math.abs(Math.sin((t - LAND) / 90)) * h * 0.12 * Math.exp(-(t - LAND) / 250);
    if (t > LAND - 40 && !st.l) { st.l = 1; if (onEvent) onEvent('ding'); }
    rays(W / 2, y, M() * 0.9, t, I * clamp((t - LAND) / 400, 0, 1), '255,215,90');
    g.save(); g.globalAlpha = I; g.translate(W / 2, y); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 24 * S;
    g.fillStyle = goldGrad(-w / 2, -h / 2, w / 2, h / 2);
    g.beginPath(); g.moveTo(-w / 2, h / 2); g.lineTo(-w / 2, -h * 0.25);
    const pk = [[-0.5, -0.25], [-0.32, 0.05], [-0.25, -0.5], [-0.1, 0], [0, -0.62], [0.1, 0], [0.25, -0.5], [0.32, 0.05], [0.5, -0.25]];
    for (const [px, py] of pk) g.lineTo(px * w, py * h);
    g.lineTo(w / 2, h / 2); g.closePath(); g.fill(); g.shadowColor = 'transparent';
    g.fillStyle = goldGrad(-w / 2, h * 0.25, w / 2, h * 0.6); g.beginPath(); g.roundRect(-w * 0.52, h * 0.28, w * 1.04, h * 0.26, h * 0.06); g.fill();
    for (const [px, py] of [[-0.5, -0.25], [-0.25, -0.5], [0, -0.62], [0.25, -0.5], [0.5, -0.25]]) { const b = g.createRadialGradient(px * w - 3 * S, py * h - 3 * S, 1, px * w, py * h, w * 0.045); b.addColorStop(0, '#fff'); b.addColorStop(1, '#f2c200'); g.fillStyle = b; g.beginPath(); g.arc(px * w, py * h, w * 0.045, 0, 7); g.fill(); }
    const J = [['#e0115f', -0.3], ['#1e6fff', 0], ['#0fb36b', 0.3]];
    for (const [c, px] of J) { g.fillStyle = c; g.beginPath(); g.ellipse(px * w, h * 0.41, w * 0.05, h * 0.085, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(px * w - w * 0.015, h * 0.38, w * 0.012, 0, 7); g.fill(); }
    g.fillStyle = '#e0115f'; g.beginPath(); g.moveTo(0, -h * 0.18); g.lineTo(w * 0.06, -h * 0.05); g.lineTo(0, h * 0.1); g.lineTo(-w * 0.06, -h * 0.05); g.closePath(); g.fill();
    g.restore();
    twinkles(st, 10, [W / 2 - w * 0.7, y - h, w * 1.4, h * 1.6], t, I * clamp((t - LAND) / 300, 0, 1));
  }

  // ---------- trophy: a spinning gold trophy rises, the crowd cheers ----------
  function trophy(st, t, dt, I, dur) {
    const h = M() * 0.55, w = h * 0.62, cy = H * 0.42, y = H + h - (H + h - cy) * ease(t / 700);
    rays(W / 2, y - h * 0.15, M(), t, I * clamp((t - 500) / 500, 0, 1), '255,220,120');
    const spin = Math.cos(t / 260), sx = 0.25 + 0.75 * Math.abs(spin);
    g.save(); g.globalAlpha = I; g.translate(W / 2, y); g.scale(sx, 1); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 24 * S;
    const gold = goldGrad(-w / 2 * (spin > 0 ? 1 : -1), 0, w / 2 * (spin > 0 ? 1 : -1), 0);
    g.fillStyle = gold;
    g.beginPath(); g.moveTo(-w * 0.45, -h * 0.5); g.lineTo(w * 0.45, -h * 0.5); g.quadraticCurveTo(w * 0.45, h * 0.0, w * 0.08, h * 0.1); g.lineTo(-w * 0.08, h * 0.1); g.quadraticCurveTo(-w * 0.45, 0, -w * 0.45, -h * 0.5); g.fill();
    g.shadowColor = 'transparent'; g.strokeStyle = gold; g.lineWidth = w * 0.07;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * w * 0.42, -h * 0.42); g.bezierCurveTo(s * w * 0.75, -h * 0.42, s * w * 0.7, -h * 0.1, s * w * 0.3, -h * 0.06); g.stroke(); }
    g.fillRect(-w * 0.07, h * 0.08, w * 0.14, h * 0.18);
    g.beginPath(); g.roundRect(-w * 0.3, h * 0.24, w * 0.6, h * 0.08, 4 * S); g.fill();
    g.fillStyle = '#3a2a1a'; g.beginPath(); g.roundRect(-w * 0.38, h * 0.32, w * 0.76, h * 0.18, 5 * S); g.fill();
    g.fillStyle = goldGrad(-w * 0.2, 0, w * 0.2, 0); g.fillRect(-w * 0.2, h * 0.37, w * 0.4, h * 0.08);
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-w * 0.2, -h * 0.3, w * 0.05, h * 0.14, 0.1, 0, 7); g.fill();
    g.fillStyle = '#fff6c9'; star4(0, -h * 0.25, w * 0.13, w * 0.04, 0, '#fff6c9');
    g.restore();
    twinkles(st, 14, [W / 2 - w, y - h * 0.7, w * 2, h * 1.2], t, I);
  }

  // ---------- air horns: two horns blast in from the sides ----------
  const BLASTS = [[250, 380], [750, 380], [1250, 1500]];
  function drawHorn(s, flip) {   // a red can with a white flared horn, pointing right
    g.fillStyle = '#d7263d'; g.beginPath(); g.roundRect(-s * 1.1, -s * 0.32, s * 0.75, s * 0.64, s * 0.12); g.fill();
    g.fillStyle = '#9e1426'; g.fillRect(-s * 1.1, -s * 0.32, s * 0.12, s * 0.64);
    g.fillStyle = '#fff'; g.font = FONT(900, s * 0.17); g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(-s * 0.72, 0); g.scale(flip || 1, 1); g.fillText('AIR', 0, 0); g.restore();
    g.fillStyle = '#2b2b2b'; g.fillRect(-s * 0.36, -s * 0.12, s * 0.2, s * 0.24);
    const hg = g.createLinearGradient(0, -s * 0.45, 0, s * 0.45); hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.5, '#e6e6e6'); hg.addColorStop(1, '#a9a9a9');
    g.fillStyle = hg; g.beginPath(); g.moveTo(-s * 0.16, -s * 0.1); g.lineTo(s * 0.55, -s * 0.18); g.quadraticCurveTo(s * 0.85, -s * 0.5, s * 0.95, -s * 0.52); g.lineTo(s * 0.95, s * 0.52); g.quadraticCurveTo(s * 0.85, s * 0.5, s * 0.55, s * 0.18); g.lineTo(-s * 0.16, s * 0.1); g.closePath(); g.fill();
    g.fillStyle = '#cfcfcf'; g.beginPath(); g.ellipse(s * 0.95, 0, s * 0.08, s * 0.52, 0, 0, 7); g.fill();
  }
  function airhorn(st, t, dt, I, dur) {
    const s = Math.min(W * 0.2, H * 0.14), inK = ease(t / 300), outK = ease((t - dur + 600) / 500);
    let on = 0; for (const [a, d] of BLASTS) if (t >= a && t < a + d) on = 1;
    const [sx, sy] = on ? [Math.sin(t / 9) * 4 * S, Math.cos(t / 11) * 3 * S] : [0, 0]; warp(on ? `translate(${sx}px,${sy}px)` : '');
    for (const side of [-1, 1]) {
      const x = side < 0 ? -s * 1.2 + (s * 2.1) * inK - s * 2.4 * outK : W + s * 1.2 - (s * 2.1) * inK + s * 2.4 * outK, y = H * 0.66;
      g.save(); g.globalAlpha = I; g.translate(x + sx, y); g.scale(side < 0 ? 1 : -1, 1); g.rotate(-0.65); drawHorn(s, side < 0 ? 1 : -1);
      if (on) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineCap = 'round';
        for (let i = 0; i < 4; i++) { const r = s * (1.05 + ((t / 80 + i * 0.6) % 2.4) * 0.6); g.globalAlpha = I * (1 - ((t / 80 + i * 0.6) % 2.4) / 2.4); g.lineWidth = 5 * S; g.beginPath(); g.arc(s * 0.6, 0, r - s * 0.4, -0.55, 0.55); g.stroke(); } }
      g.restore();
    }
  }

  // ---------- spotlight: stage lights swing around, then land on them ----------
  function spotlight(st, t, dt, I, dur) {
    const MEET = 1700, dark = 0.72 * I;
    if (!st.c1 && t > 80) { st.c1 = 1; if (onEvent) onEvent('clunk'); }
    if (!st.c2 && t > MEET) { st.c2 = 1; if (onEvent) onEvent('clunk'); }
    g.save(); g.fillStyle = `rgba(0,0,0,${dark})`; g.fillRect(0, 0, W, H);
    const tx = W / 2, ty = H * 0.45, k = ease((t - MEET + 900) / 900);
    const beams = [[-0.05 * W, -0.05 * H, 1.3], [1.05 * W, -0.05 * H, -1.1]];
    for (const [bx, by, ph] of beams) {
      const wx = bx < 0 ? W * (0.2 + 0.45 * (0.5 + 0.5 * Math.sin(t / 380 + ph))) : W * (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t / 420 + ph))), wy = H * (0.55 + 0.25 * Math.sin(t / 300 + ph));
      const ex = wx + (tx - wx) * k, ey = wy + (ty - wy) * k, r = M() * (0.2 + 0.08 * k);
      const ang = Math.atan2(ey - by, ex - bx);
      g.globalCompositeOperation = 'destination-out';
      const gr = g.createRadialGradient(ex, ey, r * 0.2, ex, ey, r * 1.1); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(ex, ey, r * 1.1, r * 1.0, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.moveTo(bx, by); g.lineTo(ex + Math.cos(ang + Math.PI / 2) * r, ey + Math.sin(ang + Math.PI / 2) * r); g.lineTo(ex - Math.cos(ang + Math.PI / 2) * r, ey - Math.sin(ang + Math.PI / 2) * r); g.closePath(); g.fill();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,240,200,${0.08 * I})`; g.beginPath(); g.moveTo(bx, by); g.lineTo(ex + Math.cos(ang + Math.PI / 2) * r, ey + Math.sin(ang + Math.PI / 2) * r); g.lineTo(ex - Math.cos(ang + Math.PI / 2) * r, ey - Math.sin(ang + Math.PI / 2) * r); g.closePath(); g.fill();
      g.globalCompositeOperation = 'source-over'; g.fillStyle = '#222'; g.beginPath(); g.arc(bx, by, 26 * S, 0, 7); g.fill(); g.fillStyle = '#fff8dc'; g.beginPath(); g.arc(bx, by, 14 * S, 0, 7); g.fill();
    }
    g.restore();
  }

  // ---------- rocket: blasts up from the bottom, leaving a smoke trail ----------
  function rocket(st, t, dt, I, dur) {
    const s = M() * 0.12, LIFT = 500, k = clamp((t - LIFT) / 2300, 0, 1), y = H * 0.82 - (H * 1.2) * k * k, x = W / 2 + Math.sin(t / 240) * 8 * S * k;
    if (!st.l && t > LIFT) { st.l = 1; if (onEvent) onEvent('liftoff'); }
    const shk = t < LIFT + 900 ? Math.sin(t / 12) * 3 * S * (t < LIFT ? t / LIFT : 1 - (t - LIFT) / 900) : 0;
    warp(shk ? `translate(${shk}px,0)` : '');
    if (t < dur - 800 && (!st.lp || t - st.lp > (st.rm ? 90 : 30))) { st.lp = t; st.pf = st.pf || []; st.pf.push({ x: x + rand(-6, 6) * S, y: y + s * 1.6, vx: rand(-1.2, 1.2) * S, vy: rand(0.5, 2) * S * (k < 0.05 ? 0.3 : 1), r: rand(10, 18) * S, gr: rand(0.5, 1.1) * S, a: 0.75, fd: 0.006, c: 'rgba(225,225,230,1)' }); }
    puffs(st, dt, I);
    g.save(); g.globalAlpha = I; g.translate(x + shk, y);
    // flame
    const fl = 1 + Math.sin(t / 25) * 0.15 + (k > 0 ? 0.6 : 0);
    g.globalCompositeOperation = 'lighter';
    const fg = g.createRadialGradient(0, s * 1.35, 0, 0, s * 1.6, s * 1.2 * fl); fg.addColorStop(0, 'rgba(255,255,220,1)'); fg.addColorStop(0.3, 'rgba(255,190,60,.9)'); fg.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = fg; g.beginPath(); g.moveTo(-s * 0.35, s * 1.05); g.quadraticCurveTo(0, s * (1.6 + 1.5 * fl), s * 0.35, s * 1.05); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
    // body
    g.fillStyle = '#b8202e'; for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(sd * s * 0.38, s * 0.2); g.lineTo(sd * s * 0.75, s * 1.0); g.lineTo(sd * s * 0.35, s * 0.95); g.closePath(); g.fill(); }
    const bg = g.createLinearGradient(-s * 0.4, 0, s * 0.4, 0); bg.addColorStop(0, '#c7ccd4'); bg.addColorStop(0.45, '#ffffff'); bg.addColorStop(1, '#8e959f');
    g.fillStyle = bg; g.beginPath(); g.moveTo(0, -s * 1.3); g.bezierCurveTo(s * 0.55, -s * 0.8, s * 0.45, s * 0.6, s * 0.32, s * 1.05); g.lineTo(-s * 0.32, s * 1.05); g.bezierCurveTo(-s * 0.45, s * 0.6, -s * 0.55, -s * 0.8, 0, -s * 1.3); g.fill();
    g.fillStyle = '#d7263d'; g.beginPath(); g.moveTo(0, -s * 1.3); g.bezierCurveTo(s * 0.3, -s * 1.05, s * 0.4, -s * 0.8, s * 0.42, -s * 0.65); g.lineTo(-s * 0.42, -s * 0.65); g.bezierCurveTo(-s * 0.4, -s * 0.8, -s * 0.3, -s * 1.05, 0, -s * 1.3); g.fill();
    g.fillStyle = '#2b4c7e'; g.beginPath(); g.arc(0, -s * 0.2, s * 0.2, 0, 7); g.fill(); g.strokeStyle = '#8e959f'; g.lineWidth = s * 0.06; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(-s * 0.06, -s * 0.26, s * 0.06, 0, 7); g.fill();
    g.fillStyle = '#4a4f57'; g.fillRect(-s * 0.3, s * 1.0, s * 0.6, s * 0.1);
    g.restore();
  }

  // ---------- disco ball: drops down, spins and throws colored light ----------
  const DISCO = ['255,60,160', '60,200,255', '255,220,60', '120,255,140', '190,110,255'];
  function disco(st, t, dt, I, dur) {
    const R = M() * 0.15, cy = H * 0.22, y = t < 600 ? -R + (cy + R) * ease(t / 600) : cy + Math.sin((t - 600) / 160) * 6 * S * Math.exp(-(t - 600) / 500);
    const beat = Math.pow(Math.max(0, Math.cos(t / 500 * Math.PI)), 8);
    g.fillStyle = `rgba(10,5,25,${0.45 * I})`; g.fillRect(0, 0, W, H);
    // light spots sweeping the room
    if (!st.sp) st.sp = Array.from({ length: st.rm ? 10 : 22 }, (_, i) => ({ a: i * 2.4, r: rand(0.25, 1.1), c: DISCO[i % DISCO.length], s: rand(0.6, 1.4) }));
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const p of st.sp) { const a = p.a + t / 900, x = W / 2 + Math.cos(a) * W * 0.55 * p.r, yy = y + Math.abs(Math.sin(a * 0.7)) * H * 0.75 * p.r, rr = 30 * S * p.s * (1 + beat * 0.4);
      const gr = g.createRadialGradient(x, yy, 0, x, yy, rr); gr.addColorStop(0, `rgba(${p.c},${0.75 * I})`); gr.addColorStop(1, `rgba(${p.c},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, yy, rr, 0, 7); g.fill(); }
    g.restore();
    g.save(); g.globalAlpha = I; g.strokeStyle = '#999'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, y - R); g.stroke();
    g.translate(W / 2, y);
    g.fillStyle = '#5b6170'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(0, 0, R, 0, 7); g.clip();
    const rows = 9, spin = t / 700;
    for (let i = 0; i < rows; i++) { const la0 = -Math.PI / 2 + i * Math.PI / rows, la1 = la0 + Math.PI / rows, n = Math.max(4, Math.round(Math.cos((la0 + la1) / 2) * 16));
      for (let j = 0; j < n; j++) { const lo = j / n * Math.PI * 2 + spin, lo1 = lo + Math.PI * 2 / n; if (Math.cos((lo + lo1) / 2) < 0) continue;
        const x0 = Math.sin(lo) * Math.cos((la0 + la1) / 2) * R, x1 = Math.sin(lo1) * Math.cos((la0 + la1) / 2) * R, y0 = Math.sin(la0) * R, y1 = Math.sin(la1) * R;
        const b = 0.4 + 0.5 * Math.abs(Math.sin(j * 1.7 + i * 2.3 + spin * 3)), flash = Math.sin(j * 3.1 + i * 1.3 + t / 120) > 0.97;
        g.fillStyle = flash ? '#fff' : `rgb(${Math.round(140 + 110 * b)},${Math.round(145 + 105 * b)},${Math.round(160 + 95 * b)})`;
        g.fillRect(Math.min(x0, x1) + 0.6, y0 + 0.6, Math.abs(x1 - x0) - 1.2, y1 - y0 - 1.2); } }
    g.restore();
    const sh = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.2, 0, 0, R); sh.addColorStop(0, 'rgba(255,255,255,.25)'); sh.addColorStop(1, 'rgba(0,0,20,.45)'); g.fillStyle = sh; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    g.fillStyle = '#777'; g.fillRect(-R * 0.12, -R * 1.08, R * 0.24, R * 0.12);
    g.restore();
  }

  // ---------- thrown things that hit the glass: pie, snowball, water balloon ----------
  // Each throw flies in from below, grows as it gets closer, and hits the screen at (x, y).
  function throws(st, times, draw, hit, after, FLY) {
    FLY = FLY || 340;
    if (!st.th) st.th = times.slice(0, st.rm ? 1 : times.length).map(at => ({ at, x: rand(0.25, 0.75) * W, y: rand(0.25, 0.6) * H, sx: rand(0.1, 0.9) * W, seed: Math.floor(rand(1, 1e6)), hit: false }));
    return (t, I) => {
      st.I = I;
      for (const s of st.th) {
        const age = t - s.at; if (age < 0) continue;
        if (age < FLY) { const k = age / FLY, sc = 0.2 + 0.8 * k * k, x = s.sx + (s.x - s.sx) * k, y = H * 1.1 + (s.y - H * 1.1) * k - Math.sin(k * Math.PI) * H * 0.2;
          g.save(); g.globalAlpha = I; g.translate(x, y); g.rotate(k * 5); g.scale(sc, sc); draw(s); g.restore(); continue; }
        if (!s.hit) { s.hit = true; hit(s); }
        after(s, age - FLY);
      }
    };
  }
  function pie(st, t, dt, I, dur) {
    const R = M() * 0.2;
    const run = st.run || (st.run = throws(st, [150], () => {
      g.fillStyle = '#c98a43'; g.beginPath(); g.ellipse(0, 0, R, R * 0.4, 0, 0, 7); g.fill();
      g.fillStyle = '#fffdf5'; blob(0, -R * 0.15, R * 0.85, 3); g.fill();
      g.fillStyle = '#d23a4b'; g.beginPath(); g.arc(0, -R * 0.35, R * 0.1, 0, 7); g.fill();
    }, s => { if (onEvent) onEvent('splat'); s.slide = 0; }, (s, a) => {
      s.slide = Math.max(0, a - 700) * 0.05 * S;
      const sc = Math.min(1, 0.6 + a / 120 * 0.4), y = s.y + s.slide, top = s.y;
      // the cream trail it leaves as it slides
      if (s.slide > 0) { g.fillStyle = 'rgba(255,253,245,.75)'; g.beginPath(); g.roundRect(s.x - R * 0.9, top, R * 1.8, s.slide, R * 0.3); g.fill(); }
      g.save(); g.globalAlpha = st.I;
      g.fillStyle = 'rgba(205,190,160,.5)'; blob(s.x + 4 * S, y + 6 * S, R * 1.45 * sc, s.seed); g.fill();
      g.fillStyle = '#fffdf5'; blob(s.x, y, R * 1.4 * sc, s.seed); g.fill();
      g.fillStyle = '#ffffff'; blob(s.x - R * 0.1, y - R * 0.15, R * 0.9 * sc, s.seed + 5); g.fill();
      const r = rng(s.seed);
      for (let i = 0; i < 8; i++) { const an = r() * 7, d = R * (0.3 + r() * 0.9) * sc; g.fillStyle = '#c98a43'; g.save(); g.translate(s.x + Math.cos(an) * d, y + Math.sin(an) * d); g.rotate(an); g.fillRect(-R * 0.08, -R * 0.03, R * 0.16, R * 0.06); g.restore(); }
      for (let i = 0; i < 12; i++) { const an = r() * 7, d = R * (1.4 + r() * 0.8) * sc; g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(s.x + Math.cos(an) * d, y + Math.sin(an) * d, (3 + r() * 7) * S, 0, 7); g.fill(); }
      g.fillStyle = '#d23a4b'; g.beginPath(); g.arc(s.x + R * 0.2, y - R * 0.2, R * 0.1, 0, 7); g.fill();
      g.restore();
    }));
    const hitAt = st.th && st.th[0] && st.th[0].hit ? t - st.th[0].at - 340 : -1;
    const [sx, sy] = shake2(hitAt, 8); warp(hitAt >= 0 && hitAt < 300 ? `translate(${sx}px,${sy}px)` : '');
    g.save(); g.globalAlpha = I * clamp((dur - t) / 700, 0, 1); run(t, I); g.restore();
  }
  function snowball(st, t, dt, I, dur) {
    const R = M() * 0.07, k = dt / 16;
    if (!st.p) st.p = [];
    const run = st.run || (st.run = throws(st, [100, 650, 1150], () => {
      const gr = g.createRadialGradient(-R * 0.3, -R * 0.3, R * 0.1, 0, 0, R); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c8d8ec'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
    }, s => { if (onEvent) onEvent('poof'); for (let i = 0; i < (st.rm ? 20 : 60); i++) { const a = rand(0, 7), v = rand(1, 7) * S; st.p.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(1.5, 4.5) * S, a: 1 }); } }, (s, a) => {
      const f = clamp(1 - (a - 1200) / 1200, 0, 1); if (f <= 0) return;
      g.save(); g.globalAlpha = st.I * f * 0.9; const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, R * 2.4); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.6, 'rgba(240,246,255,.7)'); gr.addColorStop(1, 'rgba(240,246,255,0)');
      g.fillStyle = gr; blob(s.x, s.y, R * 2.2 * Math.min(1, 0.5 + a / 100), s.seed); g.fill(); g.restore();
    }));
    run(t, I);
    g.save(); g.fillStyle = '#fff';
    for (const p of st.p) { p.vx *= 0.94; p.vy = p.vy * 0.94 + 0.12 * S * k; p.x += p.vx * k; p.y += p.vy * k; p.a -= 0.008 * k; if (p.a <= 0) continue; g.globalAlpha = I * p.a; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.restore(); st.p = st.p.filter(p => p.a > 0);
  }
  function waterballoon(st, t, dt, I, dur) {
    const R = M() * 0.12, k = dt / 16;
    if (!st.p) st.p = [];
    const run = st.run || (st.run = throws(st, [150, 1100], () => {
      const gr = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R); gr.addColorStop(0, '#9fdcff'); gr.addColorStop(0.6, '#2f8fe0'); gr.addColorStop(1, '#14569c');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, R * 0.9, R, 0, 0, 7); g.fill(); g.fillStyle = '#14569c'; g.beginPath(); g.moveTo(-R * 0.1, R); g.lineTo(R * 0.1, R); g.lineTo(0, R * 0.88); g.fill();
      g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(-R * 0.35, -R * 0.4, R * 0.18, R * 0.1, -0.6, 0, 7); g.fill();
    }, s => { if (onEvent) onEvent('splash'); s.dr = []; const r = rng(s.seed); for (let i = 0; i < 7; i++) s.dr.push({ dx: (r() - 0.5) * R * 2.4, w: (5 + r() * 9) * S, sp: (0.06 + r() * 0.08) * S, delay: r() * 400 });
      for (let i = 0; i < (st.rm ? 20 : 55); i++) { const a = rand(0, 7), v = rand(3, 12) * S; st.p.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 6) * S, a: 1 }); } }, (s, a) => {
      const f = clamp(1 - (a - 2400) / 800, 0, 1); if (f <= 0) return;
      g.save(); g.globalAlpha = st.I * f;
      g.fillStyle = 'rgba(140,200,255,.32)'; blob(s.x, s.y, R * 1.8 * Math.min(1, 0.5 + a / 90), s.seed); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2 * S; blob(s.x, s.y, R * 1.8 * Math.min(1, 0.5 + a / 90), s.seed); g.stroke();
      for (const d of s.dr) { const len = Math.min(H * 0.4, Math.max(0, a - d.delay) * d.sp); if (!len) continue; const x = s.x + d.dx, y0 = s.y + R * 0.6;
        g.fillStyle = 'rgba(150,210,255,.45)'; g.fillRect(x - d.w / 2, y0, d.w, len); g.fillStyle = 'rgba(220,240,255,.85)'; g.beginPath(); g.arc(x, y0 + len, d.w * 0.6, 0, 7); g.fill(); }
      // bits of the burst balloon
      const r = rng(s.seed + 2); g.fillStyle = '#1e70c0'; for (let i = 0; i < 3; i++) { g.save(); g.translate(s.x + (r() - 0.5) * R * 2, s.y + (r() - 0.5) * R * 2 + a * 0.03 * S); g.rotate(r() * 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(R * 0.3, R * 0.08); g.lineTo(R * 0.1, R * 0.25); g.closePath(); g.fill(); g.restore(); }
      g.restore();
    }));
    run(t, I);
    g.save(); g.fillStyle = 'rgba(200,232,255,.9)';
    for (const p of st.p) { p.vx *= 0.95; p.vy = p.vy * 0.95 + 0.25 * S * k; p.x += p.vx * k; p.y += p.vy * k; p.a -= 0.015 * k; if (p.a <= 0) continue; g.globalAlpha = I * p.a; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    g.restore(); st.p = st.p.filter(p => p.a > 0);
  }

  // ---------- paper airplane: loops around, then pokes the screen ----------
  function drawPlane(s) {   // pointing right
    g.fillStyle = '#ffffff'; g.strokeStyle = '#9aa3ad'; g.lineWidth = Math.max(1, s * 0.03); g.lineJoin = 'round';
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.8, -s * 0.55); g.lineTo(-s * 0.4, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#dfe5ec'; g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.4, 0); g.lineTo(-s * 0.65, s * 0.3); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#c4ccd6'; g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.4, 0); g.lineTo(-s * 0.5, s * 0.12); g.closePath(); g.fill();
  }
  function plane(st, t, dt, I, dur) {
    const s = M() * 0.09, LOOP = [600, 1900], POKE = 2600;
    let x, y, ang, sc = 1;
    if (t < LOOP[0]) { const k = t / LOOP[0]; x = -s * 2 + (W * 0.5 + s * 2) * k; y = H * 0.55 - Math.sin(k * 3) * H * 0.04; ang = -0.1; }
    else if (t < LOOP[1]) { const k = (t - LOOP[0]) / (LOOP[1] - LOOP[0]), a = k * Math.PI * 2, r = M() * 0.22; x = W * 0.5 + Math.sin(a) * r; y = H * 0.55 - r + Math.cos(a) * r; ang = -a; if (!st.w) { st.w = 1; if (onEvent) onEvent('whoosh'); } }
    else if (t < POKE) { const k = ease((t - LOOP[1]) / (POKE - LOOP[1])); x = W * 0.5 + (W * 0.5 - W * 0.5) * k; y = H * 0.55 + (H * 0.42 - H * 0.55) * k; sc = 1 + k * 2.2; ang = -0.25 * (1 - k); }
    else { const k = (t - POKE) / 900; x = W * 0.5 + Math.sin(k * 6) * 10 * S; y = H * 0.42 + k * k * H * 0.8; sc = 3.2; ang = 0.5 + k * 2; }
    if (t >= POKE && !st.p) { st.p = 1; if (onEvent) onEvent('tap'); }
    if (t >= POKE && t < POKE + 700) { const k = (t - POKE) / 700; g.save(); g.globalAlpha = I * (1 - k); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3 * S; for (const m of [1, 1.6]) { g.beginPath(); g.arc(W / 2 + s * 3, H * 0.42, M() * 0.05 * m + k * M() * 0.12, 0, 7); g.stroke(); } g.restore(); }
    const [sx, sy] = shake2(t - POKE, 5, 200); warp(t >= POKE && t < POKE + 200 ? `translate(${sx}px,${sy}px)` : '');
    g.save(); g.globalAlpha = I; g.translate(x, y); g.rotate(ang); g.scale(sc, sc); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 12 * S; g.shadowOffsetY = 8 * S; drawPlane(s); g.restore();
  }

  // ---------- rubber chicken: flops across the screen, squawking ----------
  function drawChicken(s, flop) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs
    g.strokeStyle = '#f08c00'; g.lineWidth = s * 0.06; for (const lx of [-0.15, 0.1]) { g.beginPath(); g.moveTo(lx * s, s * 0.25); g.quadraticCurveTo(lx * s + flop * s * 0.2, s * 0.6, lx * s + s * 0.05, s * 0.75); g.stroke(); }
    // body
    const bg = g.createLinearGradient(0, -s * 0.4, 0, s * 0.4); bg.addColorStop(0, '#fff3a3'); bg.addColorStop(0.6, '#ffd60a'); bg.addColorStop(1, '#e0a800');
    g.fillStyle = bg; g.beginPath(); g.ellipse(0, 0, s * 0.62, s * 0.32, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(190,140,0,.6)'; g.lineWidth = s * 0.02; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-s * 0.25 + i * s * 0.12, -s * 0.02, s * 0.12, 0.2, 2.6); g.stroke(); }
    // floppy neck and head
    const nx = s * 0.55, hx = nx + s * 0.45, hy = -s * 0.15 + flop * s * 0.4;
    g.strokeStyle = '#ffd60a'; g.lineWidth = s * 0.16; g.beginPath(); g.moveTo(nx - s * 0.05, -s * 0.05); g.quadraticCurveTo(nx + s * 0.2, -s * 0.35 + flop * s * 0.3, hx, hy); g.stroke();
    g.fillStyle = '#ffd60a'; g.beginPath(); g.arc(hx, hy, s * 0.14, 0, 7); g.fill();
    g.fillStyle = '#e03131'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(hx - s * 0.08 + i * s * 0.08, hy - s * 0.15, s * 0.055, 0, 7); g.fill(); }
    g.fillStyle = '#f08c00'; g.beginPath(); g.moveTo(hx + s * 0.1, hy - s * 0.04); g.lineTo(hx + s * 0.32, hy - s * 0.02 - s * 0.06 * Math.abs(flop)); g.lineTo(hx + s * 0.11, hy + s * 0.02); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(hx + s * 0.1, hy + s * 0.03); g.lineTo(hx + s * 0.28, hy + s * 0.06 + s * 0.08 * Math.abs(flop)); g.lineTo(hx + s * 0.1, hy + s * 0.07); g.closePath(); g.fill();
    g.fillStyle = '#222'; g.beginPath(); g.moveTo(hx - s * 0.02, hy - s * 0.06); g.lineTo(hx + s * 0.06, hy - s * 0.02); g.moveTo(hx + s * 0.06, hy - s * 0.06); g.lineTo(hx - s * 0.02, hy - s * 0.02); g.strokeStyle = '#222'; g.lineWidth = s * 0.025; g.stroke();
    g.fillStyle = '#e03131'; g.beginPath(); g.ellipse(hx + s * 0.06, hy + s * 0.12, s * 0.04, s * 0.07, 0, 0, 7); g.fill();
    // tail
    g.fillStyle = '#ffd60a'; g.beginPath(); g.moveTo(-s * 0.55, -s * 0.1); g.lineTo(-s * 0.85, -s * 0.3 - flop * s * 0.1); g.lineTo(-s * 0.6, s * 0.05); g.closePath(); g.fill();
  }
  function chicken(st, t, dt, I, dur) {
    const s = M() * 0.28, T = dur - 400, k = t / T, x = -s * 1.3 + (W + s * 2.6) * k, hop = 520, ph = (t % hop) / hop, y = H * 0.78 - Math.sin(ph * Math.PI) * H * 0.22;
    const n = Math.floor(t / hop); if (n !== st.n) { st.n = n; if (onEvent && t < T) onEvent(n % 2 ? 'squeak' : 'squawk'); }
    const flop = Math.sin(t / 70) * (ph < 0.15 || ph > 0.85 ? 1 : 0.4);
    g.save(); g.globalAlpha = I; g.translate(x, y); g.rotate(Math.sin(ph * Math.PI * 2) * 0.35); g.scale(1 + (ph < 0.08 ? 0.15 : 0), 1 - (ph < 0.08 ? 0.15 : 0)); drawChicken(s, flop); g.restore();
  }

  // ---------- tumbleweed: rolls across in an awkward silence ----------
  function tumbleweed(st, t, dt, I, dur) {
    const R = M() * 0.14, k = t / dur, x = -R + (W + R * 2) * k, b = Math.abs(Math.sin(t / 330)), y = H * 0.82 - R - b * H * 0.06;
    if (!st.tw2) { const r = rng(91); st.tw2 = Array.from({ length: 60 }, () => [r() * 7, r() * 7, 0.4 + r() * 0.6, r() * 0.6]); }
    // wind streaks
    g.save(); g.globalAlpha = I * 0.5; g.strokeStyle = 'rgba(240,225,190,.7)'; g.lineWidth = 2 * S; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const sx = ((t * 0.6 * S + i * W * 0.23) % (W * 1.4)) - W * 0.2, sy = H * (0.25 + i * 0.1); g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + 50 * S, sy - 8 * S, sx + 110 * S, sy); g.stroke(); }
    g.restore();
    if (b < 0.08 && (!st.lb || t - st.lb > 200)) { st.lb = t; addPuffs(st, x, H * 0.82, 4, 0.8, 'rgba(210,185,140,1)'); }
    puffs(st, dt, I);
    g.save(); g.globalAlpha = I; g.translate(x, y); g.rotate(t / 160);
    g.strokeStyle = '#8a6a3d'; g.lineWidth = 2 * S;
    for (const [a0, a1, rr, off] of st.tw2) { g.beginPath(); g.ellipse(Math.cos(a0) * R * off, Math.sin(a0) * R * off, R * rr, R * rr * 0.6, a1, a0, a0 + 2.2); g.stroke(); }
    g.strokeStyle = '#b08850'; g.lineWidth = 1.2 * S; for (const [a0, a1, rr] of st.tw2.slice(0, 30)) { g.beginPath(); g.arc(0, 0, R * rr * 0.9, a0, a0 + a1 * 3); g.stroke(); }
    g.restore();
  }

  // ---------- crickets: chirp and hop around when nobody laughs ----------
  function drawCricket(s, legs) {
    g.lineCap = 'round'; g.strokeStyle = '#3d4a1f'; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(-s * 0.1, 0); g.lineTo(-s * 0.55, -s * 0.45 * legs); g.lineTo(-s * 0.75, s * 0.25); g.stroke();
    g.lineWidth = s * 0.035; for (const lx of [0.1, 0.3]) { g.beginPath(); g.moveTo(lx * s, s * 0.05); g.lineTo(lx * s + s * 0.1, s * 0.25); g.stroke(); }
    g.beginPath(); g.moveTo(s * 0.48, -s * 0.06); g.quadraticCurveTo(s * 0.9, -s * 0.6, s * 1.15, -s * 0.5); g.moveTo(s * 0.48, -s * 0.06); g.quadraticCurveTo(s * 0.8, -s * 0.7, s * 0.95, -s * 0.75); g.lineWidth = s * 0.02; g.stroke();
    const bg = g.createLinearGradient(0, -s * 0.2, 0, s * 0.15); bg.addColorStop(0, '#6b7f2a'); bg.addColorStop(1, '#3d4a1f');
    g.fillStyle = bg; g.beginPath(); g.ellipse(0, 0, s * 0.42, s * 0.14, -0.05, 0, 7); g.fill();
    g.fillStyle = '#556b1e'; g.beginPath(); g.ellipse(s * 0.45, -s * 0.03, s * 0.12, s * 0.1, 0, 0, 7); g.fill();
    g.fillStyle = '#111'; g.beginPath(); g.arc(s * 0.5, -s * 0.06, s * 0.03, 0, 7); g.fill();
    g.fillStyle = 'rgba(150,170,80,.6)'; g.beginPath(); g.ellipse(-s * 0.05, -s * 0.07, s * 0.35, s * 0.07, -0.08, 0, 7); g.fill();
  }
  function crickets(st, t, dt, I, dur) {
    g.fillStyle = `rgba(8,12,30,${0.35 * I})`; g.fillRect(0, 0, W, H);
    if (!st.c) st.c = Array.from({ length: st.rm ? 2 : 4 }, (_, i) => ({ x: rand(0.15, 0.85) * W, y: H * rand(0.72, 0.9), dir: i % 2 ? -1 : 1, next: rand(300, 1200), hop: null, s: M() * rand(0.14, 0.19) }));
    g.save(); g.globalAlpha = I;
    for (const c of st.c) {
      if (!c.hop && t > c.next) { c.hop = { t0: t, x0: c.x, x1: clamp(c.x + c.dir * rand(0.1, 0.25) * W, 0.08 * W, 0.92 * W) }; if (c.x1 === c.x) c.dir *= -1; }
      let y = c.y, legs = 0.4;
      if (c.hop) { const k = (t - c.hop.t0) / 450; if (k >= 1) { c.x = c.hop.x1; c.hop = null; c.next = t + rand(500, 1300); if (Math.random() < 0.35) c.dir *= -1; } else { c.x = c.hop.x0 + (c.hop.x1 - c.hop.x0) * k; y -= Math.sin(k * Math.PI) * H * 0.15; legs = 1; } }
      const chirp = !c.hop && Math.sin(t / 45 + c.y) > 0.6;
      g.save(); g.translate(c.x, y + (chirp ? Math.sin(t / 8) * 1 * S : 0)); g.scale(c.dir, 1); drawCricket(c.s, legs); g.restore();
      if (chirp) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = FONT(700, c.s * 0.4); g.textAlign = 'center'; g.fillText('\u266A', c.x + c.dir * c.s * 0.4, y - c.s * 0.5); }
    }
    g.restore();
  }

  // ---------- slow clap ----------
  const CLAPS = [500, 1350, 2200, 3050, 3900];
  function slowclap(st, t, dt, I, dur) {
    const s = M() * 0.2;
    let gap = 1; for (const c of CLAPS) { const d = t - c; if (d > -450 && d < 400) gap = Math.min(gap, d < 0 ? Math.pow(-d / 450, 0.7) : Math.min(1, d / 400)); }
    g.save(); g.globalAlpha = I; g.translate(W / 2, H * 0.45);
    for (const side of [-1, 1]) { g.save(); g.translate(side * (s * 0.12 + gap * s * 0.55), 0); g.rotate(side * (0.15 + gap * 0.25)); g.scale(side * -1, 1); g.rotate(-Math.PI / 2 * 0.0);
      g.save(); g.scale(0.55, 0.55); g.rotate(side * 0.0); drawHand(s); g.restore(); g.restore(); }
    for (const c of CLAPS) { const d = t - c; if (d >= 0 && d < 300) { const a = 1 - d / 300; g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 4 * S; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) { const an = -Math.PI / 2 + (i - 2.5) * 0.4, r0 = s * 0.75, r1 = r0 + s * 0.3 * (0.5 + a); g.beginPath(); g.moveTo(Math.cos(an) * r0, Math.sin(an) * r0 - s * 0.3); g.lineTo(Math.cos(an) * r1, Math.sin(an) * r1 - s * 0.3); g.stroke(); } } }
    g.restore();
  }

  // ---------- rainbow arcing across ----------
  const RAINBOW = ['255,59,48', '255,149,0', '255,214,10', '52,199,89', '0,170,255', '88,86,214', '175,82,222'];
  function puffCloud(x, y, r, a) { g.fillStyle = `rgba(255,255,255,${a})`; for (const [dx, dy, rr] of [[-0.9, 0.2, 0.6], [-0.3, -0.2, 0.8], [0.4, -0.05, 0.7], [0.95, 0.25, 0.5], [0, 0.3, 0.7]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 7); g.fill(); } }
  function rainbow(st, t, dt, I, dur) {
    const cx = W / 2, cy = H * 0.78, R = Math.min(W * 0.62, H * 0.62), bw = R * 0.055, k = ease(t / 1400);
    g.save(); g.globalAlpha = I * 0.85;
    RAINBOW.forEach((c, i) => { g.strokeStyle = `rgba(${c},.75)`; g.lineWidth = bw; g.beginPath(); g.arc(cx, cy, R - i * bw, Math.PI, Math.PI + Math.PI * k); g.stroke(); });
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = bw * 7; g.beginPath(); g.arc(cx, cy, R - bw * 3, Math.PI, Math.PI + Math.PI * k); g.stroke();
    g.restore();
    g.save(); g.globalAlpha = I; puffCloud(cx - R + bw * 3, cy, R * 0.18, 0.95); if (k > 0.95) puffCloud(cx + R - bw * 3, cy, R * 0.18 * ease((t - 1300) / 400), 0.95); g.restore();
    twinkles(st, 8, [cx - R, cy - R, R * 2, R], t, I * k);
  }

  // ---------- sunshine: warm rays sweep in ----------
  function sunshine(st, t, dt, I, dur) {
    const sx = W * 0.85, sy = H * 0.08, k = ease(t / 900);
    g.save(); const wg = g.createRadialGradient(sx, sy, 0, sx, sy, Math.hypot(W, H)); wg.addColorStop(0, `rgba(255,200,80,${0.45 * I})`); wg.addColorStop(0.5, `rgba(255,170,60,${0.18 * I})`); wg.addColorStop(1, `rgba(255,140,40,${0.06 * I})`); g.fillStyle = wg; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.translate(sx, sy); g.rotate(t / 4000);
    for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); const L = Math.hypot(W, H) * k, gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(255,236,170,${0.32 * I})`); gr.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, -L * 0.07); g.lineTo(L, L * 0.07); g.closePath(); g.fill(); }
    g.restore();
    const R = M() * 0.12 * k; g.save(); g.globalAlpha = I; const sg = g.createRadialGradient(sx, sy, 0, sx, sy, R * 2.2); sg.addColorStop(0, '#fffbe0'); sg.addColorStop(0.45, '#ffd23f'); sg.addColorStop(0.5, 'rgba(255,200,60,.6)'); sg.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, R * 2.2, 0, 7); g.fill(); g.restore();
  }

  // ---------- tornado: spins up and pulls the screen in ----------
  function tornado(st, t, dt, I, dur) {
    const k = clamp(t / 700, 0, 1) * clamp((dur - 400 - t) / 700, 0, 1), cx = W * (0.5 + 0.25 * Math.sin(t / 900)), top = H * 0.05, bot = H * 0.9, Hh = bot - top;
    warp(`scale(${1 - 0.08 * k}) rotate(${Math.sin(t / 140) * 2.5 * k}deg) translate(${Math.sin(t / 90) * 4 * k}px,0)`);
    g.fillStyle = `rgba(40,45,55,${0.3 * I})`; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = I * k;
    for (let i = 0; i < 26; i++) { const u = i / 25, y = top + u * Hh, w = (M() * 0.42) * (1 - u * 0.85) + 8 * S, x = cx + Math.sin(u * 5 + t / 200) * 30 * S * u;
      g.strokeStyle = `rgba(${150 - u * 40},${155 - u * 40},${165 - u * 40},${0.55 - u * 0.2})`; g.lineWidth = (6 + 10 * (1 - u)) * S;
      g.beginPath(); g.ellipse(x, y, w, w * 0.18, 0, (t / 120 + i) % 6.28, (t / 120 + i) % 6.28 + 4.2); g.stroke(); }
    if (!st.d) st.d = Array.from({ length: st.rm ? 8 : 22 }, () => ({ u: rand(0.1, 1), a: rand(0, 7), s: rand(3, 8), c: ['#6b4f2a', '#3a7d2c', '#8a8a8a', '#a0522d'][Math.floor(rand(0, 4))] }));
    for (const d of st.d) { d.a += 0.12 * (dt / 16) * (1.5 - d.u); const y = top + d.u * Hh, w = (M() * 0.42) * (1 - d.u * 0.85) + 12 * S; const x = cx + Math.cos(d.a) * w * 1.1;
      g.fillStyle = d.c; g.save(); g.translate(x, y + Math.sin(d.a) * w * 0.2); g.rotate(d.a * 2); g.fillRect(-d.s * S / 2, -d.s * S / 3, d.s * S, d.s * S * 0.66); g.restore(); }
    g.restore();
  }

  // ---------- lightning strike: one bolt that sizzles a corner ----------
  function lightning(st, t, dt, I, dur) {
    if (!st.b) { const left = Math.random() < 0.5; st.x = left ? W * rand(0.08, 0.22) : W * rand(0.78, 0.92); st.y = H * rand(0.78, 0.9); st.b = bolt(st.x + rand(-0.15, 0.15) * W, -10, st.x, st.y, 60 * S); st.br = bolt(st.b[24][0], st.b[24][1], st.b[24][0] + rand(-90, 90) * S, st.b[24][1] + 120 * S, 25 * S); }
    const HIT = 250;
    if (t > HIT && !st.h) { st.h = 1; if (onEvent) onEvent('thunder'); }
    if (t > HIT + 300 && !st.z) { st.z = 1; if (onEvent) onEvent('sizzle'); }
    const fl = t > HIT && t < HIT + 260 ? (Math.sin((t - HIT) / 18) > 0 ? 1 : 0.4) * (1 - (t - HIT) / 260) : 0;
    g.fillStyle = `rgba(15,20,40,${0.3 * I})`; g.fillRect(0, 0, W, H);
    if (fl) { g.fillStyle = `rgba(220,230,255,${0.55 * fl * I})`; g.fillRect(0, 0, W, H); }
    const [sx, sy] = shake2(t - HIT, 10); warp(t > HIT && t < HIT + 300 ? `translate(${sx}px,${sy}px)` : '');
    if (t > HIT - 80 && t < HIT + 450) {
      const a = I * (t < HIT ? 0.5 : 1 - (t - HIT) / 450);
      g.save(); g.globalAlpha = a; g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [pts, w] of [[st.b, 1], [st.br, 0.5]]) { g.strokeStyle = 'rgba(160,190,255,.5)'; g.lineWidth = 14 * S * w; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
        g.strokeStyle = '#fff'; g.lineWidth = 3.5 * S * w; g.stroke(); }
      g.restore();
    }
    if (t > HIT) {   // the scorch mark, smoking and glowing
      const a = I * clamp(1 - (t - dur + 900) / 900, 0, 1), r = M() * 0.1;
      g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(20,12,8,.85)'; blob(st.x, st.y, r, 77); g.fill();
      g.globalCompositeOperation = 'lighter'; const eg = g.createRadialGradient(st.x, st.y, 0, st.x, st.y, r * 0.9); eg.addColorStop(0, `rgba(255,140,40,${0.5 + 0.3 * Math.sin(t / 60)})`); eg.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = eg; g.beginPath(); g.arc(st.x, st.y, r * 0.9, 0, 7); g.fill(); g.restore();
      if (!st.ls || t - st.ls > 90) { st.ls = t; st.pf = st.pf || []; st.pf.push({ x: st.x + rand(-r, r) * 0.5, y: st.y, vx: rand(-0.3, 0.3) * S, vy: -rand(1, 2) * S, r: rand(6, 12) * S, gr: 0.5 * S, a: 0.5, fd: 0.008, c: 'rgba(90,90,95,1)' }); }
      puffs(st, dt, I);
    }
  }

  // ---------- fog rolls in, then gets wiped away ----------
  function fogSprite() {
    const k = 'fog'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = rng(5);
    for (let i = 0; i < 18; i++) { const px = 40 + r() * 176, py = 60 + r() * 136, rr = 30 + r() * 60, gr = x.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, 'rgba(235,238,242,.5)'); gr.addColorStop(1, 'rgba(235,238,242,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); }
    return (sprites[k] = c);
  }
  function fog(st, t, dt, I, dur) {
    const WIPE = dur - 1500, sp = fogSprite(), k = ease(t / 1400);
    if (!st.f) st.f = Array.from({ length: st.rm ? 10 : 22 }, (_, i) => ({ side: i % 2 ? -1 : 1, y: rand(-0.1, 0.9) * H, s: rand(0.7, 1.4) * M(), d: rand(0, 0.5), v: rand(0.02, 0.05) }));
    const wx = t > WIPE ? -W * 0.3 + (W * 1.6) * ease((t - WIPE) / 1100) : -1e9;
    if (t > WIPE && !st.w) { st.w = 1; if (onEvent) onEvent('wipe'); }
    g.save(); g.beginPath(); g.rect(Math.max(wx, -10), 0, W * 3, H); g.clip(); g.globalAlpha = I * 0.8;
    for (const f of st.f) { const x = f.side < 0 ? -f.s + (W * (0.5 + f.d) + f.s * 0.3) * k + Math.sin(t / 2000 + f.y) * 30 * S : W - (W * (0.5 + f.d) - f.s * 0.3) * k + Math.sin(t / 2100 + f.y) * 30 * S;
      g.drawImage(sp, x - f.s / 2, f.y - f.s / 2, f.s, f.s); }
    g.fillStyle = `rgba(225,230,236,${0.2 * k})`; g.fillRect(0, 0, W, H);
    g.restore();
    if (t > WIPE && wx < W) { g.save(); g.globalAlpha = I * 0.6; const gr = g.createLinearGradient(wx - 40 * S, 0, wx + 20 * S, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,.5)'); g.fillStyle = gr; g.fillRect(wx - 40 * S, 0, 60 * S, H); g.restore(); }
  }

  // ---------- shooting stars ----------
  function shootingstars(st, t, dt, I, dur) {
    g.fillStyle = `rgba(5,8,30,${0.45 * I})`; g.fillRect(0, 0, W, H);
    twinkles(st, 40, [0, 0, W, H * 0.8], t, I * 0.8);
    if (!st.s) st.s = [200, 900, 1500, 2300, 2900, 3500].slice(0, st.rm ? 2 : 6).map(at => ({ at, x: rand(0.3, 1.1) * W, y: rand(-0.05, 0.35) * H, a: rand(2.4, 2.7), v: rand(0.9, 1.4) * M() / 400 }));
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const s of st.s) { const age = t - s.at; if (age < 0 || age > 1100) continue; if (!s.p) { s.p = 1; if (onEvent) onEvent('chime'); }
      const d = age * s.v, x = s.x + Math.cos(s.a) * d, y = s.y + Math.sin(s.a) * d * -1 * -1, L = Math.min(d, 280 * S), a = I * (1 - age / 1100);
      const tx = x - Math.cos(s.a) * L, ty = y - Math.sin(s.a) * L, gr = g.createLinearGradient(x, y, tx, ty); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(160,190,255,0)');
      g.strokeStyle = gr; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
      g.globalAlpha = a; star4(x, y, 10 * S, 2.5 * S, age / 200); g.globalAlpha = 1; }
    g.restore();
  }

  // ---------- kiss marks stamped on the screen ----------
  function lipsPath(w) {
    g.beginPath(); g.moveTo(-w, 0);
    g.bezierCurveTo(-w * 0.7, -w * 0.45, -w * 0.25, -w * 0.55, 0, -w * 0.22); g.bezierCurveTo(w * 0.25, -w * 0.55, w * 0.7, -w * 0.45, w, 0);
    g.bezierCurveTo(w * 0.6, w * 0.6, -w * 0.6, w * 0.6, -w, 0); g.closePath();
  }
  function kiss(st, t, dt, I, dur) {
    if (!st.k) st.k = [150, 650, 1100, 1550, 1950].slice(0, st.rm ? 2 : 5).map((at, i) => ({ at, x: rand(0.2, 0.8) * W, y: rand(0.18, 0.7) * H, r: rand(-0.5, 0.5), s: M() * rand(0.1, 0.16), c: ['#d6143b', '#c2185b', '#e8335a', '#a50e2d'][i % 4], seed: i * 7 + 3 }));
    g.save();
    for (const k of st.k) { const age = t - k.at; if (age < 0) continue; if (!k.p) { k.p = 1; if (onEvent) onEvent('mwah'); }
      const sc = age < 120 ? 1.6 - 0.6 * (age / 120) : 1, a = I * (age < 120 ? age / 120 : 1) * clamp((dur - t) / 800, 0, 1);
      g.save(); g.globalAlpha = a; g.translate(k.x, k.y); g.rotate(k.r); g.scale(sc, sc);
      g.fillStyle = k.c; lipsPath(k.s); g.fill();
      g.globalCompositeOperation = 'destination-out'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = Math.max(1, k.s * 0.025);
      const r = rng(k.seed); for (let i = 0; i < 14; i++) { const x = (r() - 0.5) * k.s * 1.7; g.beginPath(); g.moveTo(x, -k.s * 0.35); g.lineTo(x + (r() - 0.5) * k.s * 0.1, k.s * 0.38); g.stroke(); }
      g.lineWidth = k.s * 0.06; g.beginPath(); g.moveTo(-k.s * 0.85, 0.02 * k.s); g.quadraticCurveTo(0, k.s * 0.12, k.s * 0.85, 0.02 * k.s); g.stroke();
      g.restore(); }
    g.restore();
  }

  // ---------- a love letter flies in and opens into hearts ----------
  function letter(st, t, dt, I, dur) {
    const w = M() * 0.42, h = w * 0.64, LAND = 600, OPEN = 1100, BURST = 1700, cx = W / 2, cy = H * 0.5;
    const k = ease(t / LAND), x = cx + (1 - k) * -W * 0.6, y = cy + (1 - k) * H * 0.3, rot = (1 - k) * -1.2;
    if (t > 50 && !st.w) { st.w = 1; if (onEvent) onEvent('whoosh'); }
    if (t > BURST && !st.b) { st.b = 1; if (onEvent) onEvent('chime'); st.h = Array.from({ length: st.rm ? 10 : 26 }, () => { const a = rand(-Math.PI * 0.95, -Math.PI * 0.05), v = rand(3, 9) * S; return { x: cx, y: cy - h * 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: rand(8, 18) * S, r: rand(-0.4, 0.4) }; }); }
    const fade = clamp((dur - t) / 700, 0, 1);
    g.save(); g.globalAlpha = I * fade; g.translate(x, y); g.rotate(rot);
    g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 20 * S;
    g.fillStyle = '#fff4f0'; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent';
    // heart rising out of the open envelope
    if (t > OPEN) { const hk = ease((t - OPEN) / 600); if (t < BURST + 100) fillHeart(0, -h * 0.1 - hk * h * 0.6, w * 0.16 * (1 + (t > BURST - 200 ? (t - BURST + 200) / 300 : 0))); }
    g.fillStyle = '#ffe3dc'; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(0, h * 0.08); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(200,120,110,.4)'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(-w / 2, h / 2); g.lineTo(-w * 0.05, 0); g.moveTo(w / 2, h / 2); g.lineTo(w * 0.05, 0); g.stroke();
    const fk = t < OPEN ? 1 : 1 - 2 * ease((t - OPEN) / 400);
    g.fillStyle = fk > 0 ? '#ffd0c6' : '#f7b9ad'; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(0, -h / 2 + h * 0.58 * fk); g.lineTo(w / 2, -h / 2); g.closePath(); g.fill();
    if (fk > 0.3) fillHeart(0, -h / 2 + h * 0.5 * fk, w * 0.07);
    g.restore();
    if (st.h) { const kk = dt / 16; g.save(); for (const p of st.h) { p.vy += 0.12 * S * kk; p.vx *= 0.99; p.x += p.vx * kk; p.y += p.vy * kk; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = I * fade; fillHeart(0, 0, p.s); g.restore(); } g.restore(); }
  }

  // ---------- teddy bear hug: soft arms wrap around the edges ----------
  function fuzzyArm(x0, y0, x1, y1, cx, cy, wd) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#7a4a24'; g.lineWidth = wd * 1.08; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
    g.strokeStyle = '#a8703f'; g.lineWidth = wd; g.stroke();
    g.strokeStyle = 'rgba(200,150,100,.5)'; g.lineWidth = wd * 0.35; g.stroke();
  }
  function drawPaw(x, y, r, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = '#a8703f'; g.strokeStyle = '#7a4a24'; g.lineWidth = r * 0.08; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#f2c9a0'; g.beginPath(); g.ellipse(0, r * 0.15, r * 0.48, r * 0.4, 0, 0, 7); g.fill();
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.ellipse(i * r * 0.42, -r * 0.45, r * 0.17, r * 0.15, 0, 0, 7); g.fill(); }
    g.restore();
  }
  function hug(st, t, dt, I, dur) {
    const k = ease(t / 800) * (1 - ease((t - dur + 900) / 800)), sq = 1 + Math.sin(t / 230) * 0.04 * (t > 800 ? 1 : 0), wd = M() * 0.2;
    g.save(); g.globalAlpha = I;
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -wd * 0.3 : W + wd * 0.3, y0 = H * 0.95, x1 = W / 2 + side * (W * 0.55 - W * 0.43 * k * sq), y1 = H * 0.48, cx = side < 0 ? W * 0.02 : W * 0.98, cy = H * 0.2;
      fuzzyArm(x0, y0, x1, y1, cx, cy, wd);
      drawPaw(x1, y1, wd * 0.62, side * -0.5 + Math.PI * (side < 0 ? 0.5 : -0.5));
    }
    g.restore();
    if (t > 900) { if (!st.hs) st.hs = []; if (!st.lh || t - st.lh > 300) { st.lh = t; st.hs.push({ x: W / 2 + rand(-0.15, 0.15) * W, y: H * 0.5, t0: t, s: rand(10, 18) * S }); }
      for (const h of st.hs) { const a = (t - h.t0) / 1500; if (a > 1) continue; g.save(); g.globalAlpha = I * (1 - a); fillHeart(h.x + Math.sin(a * 6) * 10 * S, h.y - a * H * 0.3, h.s); g.restore(); } }
    if (t > 800 && !st.sq) { st.sq = 1; if (onEvent) onEvent('squeeze'); }
  }

  // ---------- candy rain ----------
  const CANDY = [['#ff4d6d', '#ffffff'], ['#3a86ff', '#ffffff'], ['#06d6a0', '#fff3b0'], ['#ffbe0b', '#ff006e'], ['#8338ec', '#ffffff'], ['#fb5607', '#ffe066']];
  function candySprite(i) {
    const key = 'candy' + i; if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas'); c.width = 120; c.height = 60; const x = c.getContext('2d'), [a, b] = CANDY[i];
    x.fillStyle = a; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(60 + s * 22, 30); x.lineTo(60 + s * 54, 10); x.lineTo(60 + s * 50, 30); x.lineTo(60 + s * 54, 50); x.closePath(); x.fill(); }
    x.globalAlpha = 0.35; x.fillStyle = '#fff'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(60 + s * 24, 30); x.lineTo(60 + s * 50, 18); x.lineTo(60 + s * 46, 30); x.fill(); }
    x.globalAlpha = 1; x.fillStyle = a; x.beginPath(); x.arc(60, 30, 25, 0, 7); x.fill();
    x.save(); x.beginPath(); x.arc(60, 30, 25, 0, 7); x.clip(); x.strokeStyle = b; x.lineWidth = 7; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(60, 30, 6 + k * 5, k, k + 2.2); x.stroke(); } x.restore();
    const gl = x.createRadialGradient(52, 22, 2, 60, 30, 25); gl.addColorStop(0, 'rgba(255,255,255,.7)'); gl.addColorStop(0.4, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = gl; x.beginPath(); x.arc(60, 30, 25, 0, 7); x.fill();
    return (sprites[key] = c);
  }
  function fallers(st, t, dt, I, dur, n, make, draw, rate) {
    const k = dt / 16;
    if (!st.f) { st.f = []; for (let i = 0; i < n; i++) st.f.push(make(true)); }
    if (t < dur - 1300 && Math.random() < (rate || (st.rm ? 0.08 : 0.22))) st.f.push(make(false));
    g.save(); g.globalAlpha = I;
    for (const p of st.f) { p.vy = Math.min(p.vy + 0.08 * S * k, p.max); p.x += p.vx * k; p.y += p.vy * k; p.r += p.vr * k; g.save(); g.translate(p.x, p.y); g.rotate(p.r); draw(p); g.restore(); }
    g.restore(); st.f = st.f.filter(p => p.y < H + 80 * S);
  }
  const fallItem = (seed, extra) => Object.assign({ x: rand(0, 1) * W, y: seed ? rand(-0.7, 0) * H : -50 * S, vx: rand(-0.6, 0.6) * S, vy: rand(1, 3) * S, max: rand(3, 5.5) * S, r: rand(0, 6), vr: rand(-0.06, 0.06), w: rand(40, 60) * S }, extra || {});
  function candy(st, t, dt, I, dur) {
    if (!st.c) { st.c = 1; if (onEvent) onEvent('crinkle'); }
    fallers(st, t, dt, I, dur, st.rm ? 8 : 20, s => fallItem(s, { i: Math.floor(rand(0, CANDY.length)) }), p => g.drawImage(candySprite(p.i), -p.w / 2, -p.w / 4, p.w, p.w / 2));
  }

  // ---------- birthday cake: candles you can blow out by tapping ----------
  function cake(st, t, dt, I, dur) {
    const w = M() * 0.56, h = w * 0.62, y0 = H * 0.86, rise = ease(t / 600), y = y0 + (1 - rise) * h * 1.5;
    if (!st.tap && cv) { st.tap = () => { st.tapped = true; }; cv.addEventListener('pointerdown', st.tap); st.cleanup = () => { cv.style.pointerEvents = ''; cv.removeEventListener('pointerdown', st.tap); }; }
    if (!st.blown && (st.tapped || t > 3600)) st.blown = t;
    if (cv && !st.blown) cv.style.pointerEvents = document.body.classList.contains('traying') ? '' : 'auto';   // with the picker open, taps go to the picker
    const bt = st.blown ? t - st.blown : -1;
    if (bt >= 0 && !st.b) { st.b = 1; if (onEvent) onEvent('blow'); if (st.cleanup) { st.cleanup(); st.cleanup = null; } st.cf = Array.from({ length: st.rm ? 30 : 90 }, () => { const a = rand(-Math.PI * 0.9, -Math.PI * 0.1), v = rand(5, 13) * S; return { x: W / 2, y: y - h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: CONF[Math.floor(rand(0, CONF.length))], r: rand(0, 6), s: rand(5, 9) * S }; }); }
    if (bt > 250 && !st.pp) { st.pp = 1; if (onEvent) onEvent('pop'); }
    g.save(); g.globalAlpha = I; g.translate(W / 2, y);
    g.fillStyle = '#e9ecef'; g.beginPath(); g.ellipse(0, 0, w * 0.62, h * 0.08, 0, 0, 7); g.fill();
    const tier = (tw, th, ty, c0, c1) => {
      const gr = g.createLinearGradient(-tw / 2, 0, tw / 2, 0); gr.addColorStop(0, c1); gr.addColorStop(0.4, c0); gr.addColorStop(1, c1);
      g.fillStyle = gr; g.fillRect(-tw / 2, ty - th, tw, th); g.beginPath(); g.ellipse(0, ty, tw / 2, th * 0.14, 0, 0, Math.PI); g.fill();
      g.fillStyle = '#fff8f0'; g.beginPath(); g.ellipse(0, ty - th, tw / 2, th * 0.14, 0, 0, 7); g.fill();
      g.beginPath(); for (let i = 0; i <= 10; i++) { const x = -tw / 2 + i * tw / 10; g.lineTo(x, ty - th + (i % 2 ? th * 0.28 : th * 0.12)); } g.lineTo(tw / 2, ty - th); g.closePath(); g.fill();
      for (let i = 0; i < 9; i++) { g.fillStyle = CONF[i % CONF.length]; g.fillRect(-tw / 2 + (i + 0.5) * tw / 9 - 2 * S, ty - th * 0.4, 4 * S, 4 * S); }
    };
    tier(w, h * 0.42, 0, '#ff8fab', '#d65a7c'); tier(w * 0.68, h * 0.36, -h * 0.42, '#ffc8dd', '#e895b5');
    const top = -h * 0.78;
    for (let i = 0; i < 5; i++) { const cx = (i - 2) * w * 0.11, cy = top - h * 0.02;
      g.fillStyle = ['#4dabf7', '#ffd43b', '#69db7c', '#f783ac', '#b197fc'][i]; g.fillRect(cx - w * 0.015, cy - h * 0.22, w * 0.03, h * 0.22);
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2 * S; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - w * 0.015, cy - h * 0.05 - k * h * 0.06); g.lineTo(cx + w * 0.015, cy - h * 0.08 - k * h * 0.06); g.stroke(); }
      const fy = cy - h * 0.22;
      if (bt < 0 || bt < 120 + i * 40) { const fl = 1 + Math.sin(t / 40 + i * 2) * 0.12; g.save(); g.globalCompositeOperation = 'lighter';
        const gl = g.createRadialGradient(cx, fy - h * 0.05, 0, cx, fy - h * 0.05, h * 0.18); gl.addColorStop(0, 'rgba(255,200,80,.6)'); gl.addColorStop(1, 'rgba(255,200,80,0)'); g.fillStyle = gl; g.beginPath(); g.arc(cx, fy - h * 0.05, h * 0.18, 0, 7); g.fill(); g.restore();
        const fg = g.createLinearGradient(0, fy - h * 0.13 * fl, 0, fy); fg.addColorStop(0, '#fff6b0'); fg.addColorStop(0.6, '#ffb703'); fg.addColorStop(1, '#fb5607');
        g.fillStyle = fg; g.beginPath(); g.moveTo(cx, fy - h * 0.13 * fl); g.quadraticCurveTo(cx + w * 0.022, fy - h * 0.03, cx, fy); g.quadraticCurveTo(cx - w * 0.022, fy - h * 0.03, cx, fy - h * 0.13 * fl); g.fill(); }
      else if (bt < 1800) { g.strokeStyle = `rgba(200,200,200,${0.6 * (1 - bt / 1800)})`; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(cx, fy); for (let k = 1; k < 6; k++) g.lineTo(cx + Math.sin(bt / 150 + k + i) * 5 * S, fy - k * h * 0.05 * (bt / 600 + 0.3)); g.stroke(); }
    }
    g.restore();
    if (!st.blown) { g.save(); g.globalAlpha = I * (0.6 + 0.4 * Math.sin(t / 200)); g.fillStyle = '#fff'; g.font = FONT(800, M() * 0.045); g.textAlign = 'center'; g.fillText(TXT.blow, W / 2, y - h * 1.35); g.restore(); }
    if (st.cf) { const k = dt / 16; g.save(); g.globalAlpha = I; for (const p of st.cf) { p.vy += 0.2 * S * k; p.vx *= 0.98; p.x += p.vx * k; p.y += p.vy * k; p.r += 0.1 * k; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); } g.restore(); }
  }

  // ---------- piñata: swings, gets whacked, bursts into candy ----------
  function pinata(st, t, dt, I, dur) {
    const R = M() * 0.17, HITS = [700, 1350, 2000], BURST = 2000, cx = W / 2;
    let sw = Math.sin(t / 380) * 0.25; for (const h of HITS) if (t > h) sw += Math.sin((t - h) / 70) * 0.35 * Math.exp(-(t - h) / 300);
    const cy = H * 0.3;
    HITS.forEach((h, i) => { if (t > h && !st['h' + i]) { st['h' + i] = 1; if (onEvent) onEvent(i === HITS.length - 1 ? 'bang' : 'whack'); } });
    if (t > BURST && !st.bits) { st.bits = Array.from({ length: 14 }, (_, i) => { const a = rand(0, 7), v = rand(4, 10) * S; return { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4 * S, c: ['#ff4d6d', '#ffd166', '#06d6a0', '#3a86ff', '#8338ec'][i % 5], r: rand(0, 6), s: rand(14, 26) * S }; });
      st.f = []; for (let i = 0; i < (st.rm ? 10 : 30); i++) { const a = rand(-Math.PI, 0), v = rand(3, 9) * S; st.f.push(Object.assign(fallItem(false, { i: Math.floor(rand(0, CANDY.length)) }), { x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, max: 6 * S })); } }
    // the stick
    const sk = HITS.map(h => t - h).filter(d => d > -250 && d < 150)[0];
    if (sk !== undefined && t < BURST + 150) { const a = sk < 0 ? -1.2 + 1.2 * (1 + sk / 250) : 0.2 * (1 - sk / 150); g.save(); g.globalAlpha = I; g.translate(W * 0.95, H * 0.62); g.rotate(-0.9 + a); g.fillStyle = '#8b5a2b'; g.beginPath(); g.roundRect(-R * 3, -R * 0.08, R * 3, R * 0.16, R * 0.08); g.fill(); g.restore(); }
    if (t < BURST) {
      g.save(); g.globalAlpha = I; g.strokeStyle = '#ccc'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx + Math.sin(sw) * cy, cy - R * 0.9); g.stroke();
      g.translate(cx, 0); g.rotate(-sw); g.translate(0, cy);
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; g.save(); g.rotate(a + Math.PI / 2); g.fillStyle = ['#ff4d6d', '#ffd166', '#06d6a0', '#3a86ff', '#8338ec'][i];
        g.beginPath(); g.moveTo(-R * 0.3, -R * 0.4); g.lineTo(0, -R * 1.25); g.lineTo(R * 0.3, -R * 0.4); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 3; k++) g.fillRect(-R * 0.2 + k * R * 0.02, -R * (0.55 + k * 0.2), R * 0.4 - k * R * 0.1, R * 0.05); g.restore();
        g.fillStyle = '#f1f3f5'; g.beginPath(); g.moveTo(Math.cos(a) * R * 1.25, Math.sin(a) * R * 1.25); for (let k = 0; k < 5; k++) g.lineTo(Math.cos(a) * R * 1.25 + (k % 2 ? 4 : -4) * S, Math.sin(a) * R * 1.25 + k * 6 * S); g.lineTo(Math.cos(a) * R * 1.25, Math.sin(a) * R * 1.25 + 30 * S); g.strokeStyle = CONF[i]; g.lineWidth = 3 * S; g.stroke(); }
      const bg = g.createRadialGradient(-R * 0.2, -R * 0.2, R * 0.1, 0, 0, R * 0.6); bg.addColorStop(0, '#fff3b0'); bg.addColorStop(1, '#ffbe0b'); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, R * 0.55, 0, 7); g.fill();
      g.strokeStyle = '#ff006e'; g.lineWidth = 4 * S; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, R * (0.2 + k * 0.13), 0, 7); g.stroke(); }
      g.restore();
    }
    if (st.bits) { const k = dt / 16; g.save(); g.globalAlpha = I; for (const p of st.bits) { p.vy += 0.3 * S * k; p.x += p.vx * k; p.y += p.vy * k; p.r += 0.1 * k; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath(); g.moveTo(-p.s / 2, 0); g.lineTo(0, -p.s); g.lineTo(p.s / 2, 0); g.closePath(); g.fill(); g.restore(); } g.restore();
      fallers(st, t, dt, I, BURST + 1, 0, s => fallItem(s, { i: 0 }), p => g.drawImage(candySprite(p.i), -p.w / 2, -p.w / 4, p.w, p.w / 2)); }
  }

  // ---------- party poppers: streamers fire from both corners ----------
  function poppers(st, t, dt, I, dur) {
    const k = dt / 16, s = M() * 0.12;
    if (!st.r) { st.r = []; for (const [at, side] of [[200, -1], [550, 1]]) st.r.push({ at, side, fired: false }); }
    for (const p of st.r) if (t > p.at && !p.fired) { p.fired = true; if (onEvent) onEvent('pop');
      const ox = p.side < 0 ? W * 0.1 : W * 0.9, oy = H * 0.9;
      st.s = st.s || []; for (let i = 0; i < (st.rm ? 8 : 20); i++) { const a = -Math.PI / 2 - p.side * rand(0.15, 0.75), v = rand(9, 17) * S; st.s.push({ pts: [], x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c: CONF[Math.floor(rand(0, CONF.length))], ph: rand(0, 6), len: rand(14, 26), conf: i % 3 === 0 }); } }
    g.save(); g.globalAlpha = I;
    for (const p of st.r) { const ox = p.side < 0 ? W * 0.1 : W * 0.9, oy = H * 0.9, kick = p.fired ? Math.exp(-(t - p.at) / 120) : 0;
      g.save(); g.translate(ox, oy + kick * 10 * S); g.rotate(p.side * 0.45); g.fillStyle = '#ffd60a'; g.beginPath(); g.moveTo(-s * 0.35, -s * 0.2); g.lineTo(s * 0.35, -s * 0.2); g.lineTo(0, s); g.closePath(); g.fill();
      g.strokeStyle = '#ff006e'; g.lineWidth = 4 * S; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-s * (0.28 - i * 0.08), -s * (0.05 - i * 0.28)); g.lineTo(s * (0.28 - i * 0.08), s * (0.05 + i * 0.28) - s * 0.1); g.stroke(); }
      g.fillStyle = '#fff3b0'; g.beginPath(); g.ellipse(0, -s * 0.2, s * 0.35, s * 0.08, 0, 0, 7); g.fill(); g.restore(); }
    for (const r of st.s || []) { r.vx *= 0.97; r.vy = r.vy * 0.97 + 0.16 * S * k; r.x += r.vx * k; r.y += r.vy * k; r.pts.unshift([r.x, r.y]); if (r.pts.length > r.len) r.pts.pop();
      if (r.conf) { g.fillStyle = r.c; g.save(); g.translate(r.x, r.y); g.rotate(t / 100 + r.ph); g.fillRect(-4 * S, -2 * S, 8 * S, 4 * S); g.restore(); continue; }
      g.strokeStyle = r.c; g.lineWidth = 3.5 * S; g.lineCap = 'round'; g.beginPath(); r.pts.forEach(([x, y], i) => { const w = Math.sin(i * 0.7 + t / 90 + r.ph) * 6 * S; i ? g.lineTo(x + w, y) : g.moveTo(x + w, y); }); g.stroke(); }
    g.restore();
  }

  // ---------- pizza rain ----------
  function pizzaSprite() {
    const k = 'pizza'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = 100; c.height = 110; const x = c.getContext('2d');
    x.fillStyle = '#e9a74f'; x.beginPath(); x.moveTo(50, 105); x.lineTo(8, 18); x.quadraticCurveTo(50, 0, 92, 18); x.closePath(); x.fill();
    x.fillStyle = '#ffd25e'; x.beginPath(); x.moveTo(50, 98); x.lineTo(15, 26); x.quadraticCurveTo(50, 12, 85, 26); x.closePath(); x.fill();
    x.fillStyle = '#ffe9a0'; for (const [px, py] of [[40, 40], [60, 55], [48, 70]]) { x.beginPath(); x.ellipse(px, py, 7, 4, 0.4, 0, 7); x.fill(); }
    x.fillStyle = '#c0392b'; for (const [px, py, r] of [[38, 34, 8], [62, 38, 8], [50, 56, 7], [44, 76, 6], [64, 66, 5]]) { x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.15)'; x.beginPath(); x.arc(px + 2, py + 2, r * 0.4, 0, 7); x.fill(); x.fillStyle = '#c0392b'; }
    x.fillStyle = '#2f8a2f'; for (const [px, py] of [[55, 30], [36, 58], [58, 80]]) { x.beginPath(); x.ellipse(px, py, 4, 2, 1, 0, 7); x.fill(); }
    x.fillStyle = '#d8913b'; x.beginPath(); x.moveTo(8, 18); x.quadraticCurveTo(50, 0, 92, 18); x.quadraticCurveTo(50, 10, 8, 18); x.fill();
    return (sprites[k] = c);
  }
  function pizza(st, t, dt, I, dur) {
    fallers(st, t, dt, I, dur, st.rm ? 4 : 8, s => fallItem(s, { w: rand(60, 90) * S, vr: rand(-0.04, 0.04) }), p => g.drawImage(pizzaSprite(), -p.w / 2, -p.w * 0.55, p.w, p.w * 1.1), st.rm ? 0.04 : 0.09);
  }


  // ---------- waiting: a clock's pendulum swinging, tick... tock... ----------
  function waiting(st, t, dt, I, dur) {
    const R = M() * 0.15, cx = W / 2, cy = H * 0.17 + (1 - ease(t / 500)) * -H * 0.4, L = Math.min(H * 0.5, M() * 1.05), A = 0.38;
    const amp = A * clamp(t / 500, 0, 1), ang = amp * Math.sin((t / 1000) * Math.PI * 2);
    const half = Math.floor((t + 250) / 500); if (t > 200 && half !== st.h && t < dur - 300) { st.h = half; if (onEvent) onEvent(half % 2 ? 'tick' : 'tock'); }
    g.fillStyle = `rgba(10,12,20,${0.3 * I})`; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = I;
    // the pendulum, hanging from behind the clock
    g.save(); g.translate(cx, cy); g.rotate(-ang);
    const rg = g.createLinearGradient(-4 * S, 0, 4 * S, 0); rg.addColorStop(0, '#8a6a1f'); rg.addColorStop(0.5, '#f3d27a'); rg.addColorStop(1, '#8a6a1f');
    g.fillStyle = rg; g.fillRect(-3.5 * S, 0, 7 * S, L);
    const br = R * 0.62, bg = g.createRadialGradient(-br * 0.35, L - br * 0.35, br * 0.1, 0, L, br); bg.addColorStop(0, '#fff6cf'); bg.addColorStop(0.35, '#f2c94c'); bg.addColorStop(0.8, '#b8860b'); bg.addColorStop(1, '#7a5a08');
    g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 18 * S; g.shadowOffsetY = 6 * S;
    g.fillStyle = bg; g.beginPath(); g.arc(0, L, br, 0, 7); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = 'rgba(122,90,8,.9)'; g.lineWidth = 3 * S; g.beginPath(); g.arc(0, L, br * 0.78, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(-br * 0.35, L - br * 0.4, br * 0.22, br * 0.12, -0.6, 0, 7); g.fill();
    g.restore();
    // the clock: a dark wood case with a cream face; the minute hand races round
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 24 * S; g.shadowOffsetY = 8 * S;
    const wg = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.2, cx, cy, R * 1.25); wg.addColorStop(0, '#8b5a2b'); wg.addColorStop(1, '#3e2410');
    g.fillStyle = wg; g.beginPath(); g.arc(cx, cy, R * 1.22, 0, 7); g.fill(); g.shadowColor = 'transparent';
    g.strokeStyle = '#c9a227'; g.lineWidth = R * 0.06; g.beginPath(); g.arc(cx, cy, R * 1.04, 0, 7); g.stroke();
    const fg = g.createRadialGradient(cx - R * 0.2, cy - R * 0.25, R * 0.1, cx, cy, R); fg.addColorStop(0, '#fffdf4'); fg.addColorStop(1, '#efe3c4');
    g.fillStyle = fg; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    g.strokeStyle = '#3a2a1a'; g.lineCap = 'round';
    for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, big = i % 5 === 0; g.lineWidth = big ? R * 0.045 : R * 0.015; g.beginPath(); g.moveTo(cx + Math.sin(a) * R * (big ? 0.78 : 0.86), cy - Math.cos(a) * R * (big ? 0.78 : 0.86)); g.lineTo(cx + Math.sin(a) * R * 0.92, cy - Math.cos(a) * R * 0.92); g.stroke(); }
    const mA = t / 1000 * Math.PI * 2 * 0.5, hA = mA / 12 + 2.1;
    g.lineWidth = R * 0.07; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(hA) * R * 0.48, cy - Math.cos(hA) * R * 0.48); g.stroke();
    g.lineWidth = R * 0.045; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(mA) * R * 0.74, cy - Math.cos(mA) * R * 0.74); g.stroke();
    g.fillStyle = '#c9a227'; g.beginPath(); g.arc(cx, cy, R * 0.07, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(cx - R * 0.35, cy - R * 0.5, R * 0.35, R * 0.14, -0.5, 0, 7); g.fill();
    // "Waiting..." with the dots filling in
    const dots = '.'.repeat(1 + Math.floor(t / 450) % 3), fs = M() * 0.075, ty = Math.min(H * 0.86, cy + L + R * 0.62 + fs * 1.4);
    g.font = FONT(800, fs); g.textAlign = 'left'; g.textBaseline = 'middle'; const tw = g.measureText(TXT.waiting + '...').width;
    g.lineJoin = 'round'; g.lineWidth = fs * 0.14; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(TXT.waiting + dots, cx - tw / 2, ty); g.fillStyle = '#fff'; g.fillText(TXT.waiting + dots, cx - tw / 2, ty);
    g.restore();
  }

  // ---------- angry: a big red face, frowning, bouncing across the screen ----------
  function angry(st, t, dt, I, dur) {
    const R = M() * 0.2, k = t / dur, x = -R + (W + R * 2) * k, per = 560, ph = (t % per) / per, floor = H * 0.8, y = floor - R - Math.sin(ph * Math.PI) * H * 0.35;
    const n = Math.floor(t / per); if (n !== st.n) { st.n = n; if (onEvent && t < dur - 300) onEvent('stomp'); }
    const sq = ph < 0.1 ? 1 - (0.1 - ph) * 2 : ph > 0.9 ? 1 - (ph - 0.9) * 2 : 1;
    vignette('200,0,0', 0.35 * I);
    if (ph < 0.06 && (!st.lb || t - st.lb > 200)) { st.lb = t; addPuffs(st, x, floor, 6, 1, 'rgba(255,255,255,1)'); }
    const [sx] = shake2(t % per < 200 && ph < 0.4 ? t % per : -1, 5, 200); warp(sx ? `translate(0,${Math.abs(sx)}px)` : '');
    puffs(st, dt, I);
    g.save(); g.globalAlpha = I; g.translate(x + Math.sin(t / 20) * 2 * S, y); g.scale(1 / sq, sq);
    // steam from the top
    for (let i = 0; i < 3; i++) { const a = ((t / 600 + i / 3) % 1); g.fillStyle = `rgba(255,255,255,${0.6 * (1 - a)})`; for (const s of [-1, 1]) { g.beginPath(); g.arc(s * R * 0.55 + s * a * R * 0.4, -R * 0.9 - a * R * 0.8, R * (0.08 + a * 0.15), 0, 7); g.fill(); } }
    roundFace(R, '#ff8a80', '#e53935', '#a3151a');
    // furrowed brows
    g.fillStyle = '#3b0a0a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * R * 0.62, -R * 0.42); g.lineTo(s * R * 0.1, -R * 0.2); g.lineTo(s * R * 0.12, -R * 0.08); g.lineTo(s * R * 0.62, -R * 0.3); g.closePath(); g.fill(); }
    // eyes
    for (const s of [-1, 1]) { g.fillStyle = '#3b0a0a'; g.beginPath(); g.ellipse(s * R * 0.33, -R * 0.02, R * 0.1, R * 0.12, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(s * R * 0.33 - R * 0.03, -R * 0.06, R * 0.03, 0, 7); g.fill(); }
    // the frown
    g.strokeStyle = '#3b0a0a'; g.lineWidth = R * 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(-R * 0.38, R * 0.52); g.quadraticCurveTo(0, R * 0.22, R * 0.38, R * 0.52); g.stroke();
    // anger mark
    g.strokeStyle = '#ffd6d6'; g.lineWidth = R * 0.05; g.save(); g.translate(R * 0.6, -R * 0.6); for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(R * 0.04, R * 0.04); g.quadraticCurveTo(R * 0.06, R * 0.16, R * 0.16, R * 0.06); g.stroke(); } g.restore();
    g.restore();
  }

  // ---------- a watching eye: slides in from the right, blinks twice, slides out to the left ----------
  function eye(st, t, dt, I, dur) {
    const w = Math.min(W * 0.7, H * 0.5), h = w * 0.55, IN = 900, OUT = dur - 1100, cy = H * 0.42;
    const x = t < IN ? W + w - (W / 2 + w) * ease(t / IN) : t > OUT ? W / 2 - (W / 2 + w * 1.2) * clamp((t - OUT) / 1000, 0, 1) * clamp((t - OUT) / 1000, 0, 1) : W / 2;
    let lid = 0; for (const b of [IN + 400, IN + 750]) { const d = Math.abs(t - b); if (d < 120) lid = Math.max(lid, 1 - d / 120); }
    if (t > IN + 290 && !st.b1) { st.b1 = 1; if (onEvent) onEvent('blink'); } if (t > IN + 640 && !st.b2) { st.b2 = 1; if (onEvent) onEvent('blink'); }
    const look = t < IN ? 0.5 : t > OUT ? -0.7 : Math.sin((t - IN) / 500) * 0.5;
    g.fillStyle = `rgba(0,0,0,${0.35 * I})`; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = I; g.translate(x, cy);
    const almond = () => { g.beginPath(); g.moveTo(-w / 2, 0); g.bezierCurveTo(-w * 0.25, -h * 0.75, w * 0.25, -h * 0.75, w / 2, 0); g.bezierCurveTo(w * 0.25, h * 0.75, -w * 0.25, h * 0.75, -w / 2, 0); g.closePath(); };
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 30 * S; g.fillStyle = '#e8c1a0'; g.beginPath(); g.ellipse(0, 0, w * 0.62, h * 0.85, 0, 0, 7); g.fill(); g.shadowColor = 'transparent';
    g.save(); almond(); g.clip();
    const wg = g.createRadialGradient(0, 0, h * 0.1, 0, 0, w * 0.55); wg.addColorStop(0, '#ffffff'); wg.addColorStop(0.7, '#f1ece6'); wg.addColorStop(1, '#cdb8ad'); g.fillStyle = wg; g.fillRect(-w / 2, -h, w, h * 2);
    g.strokeStyle = 'rgba(200,60,60,.35)'; g.lineWidth = 1.2 * S; const vr = rng(3); for (let i = 0; i < 8; i++) { const s = i % 2 ? -1 : 1, yy = (vr() - 0.5) * h * 0.6; g.beginPath(); g.moveTo(s * w * 0.48, yy); g.quadraticCurveTo(s * w * 0.35, yy + (vr() - 0.5) * h * 0.3, s * w * (0.25 + vr() * 0.05), yy * 0.5); g.stroke(); }
    const ix = look * w * 0.18, ir = h * 0.42;
    const ig = g.createRadialGradient(ix, 0, ir * 0.2, ix, 0, ir); ig.addColorStop(0, '#9be0c4'); ig.addColorStop(0.5, '#2f9e78'); ig.addColorStop(1, '#0b4d3a'); g.fillStyle = ig; g.beginPath(); g.arc(ix, 0, ir, 0, 7); g.fill();
    g.strokeStyle = 'rgba(10,60,45,.5)'; g.lineWidth = 1 * S; for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; g.beginPath(); g.moveTo(ix + Math.cos(a) * ir * 0.4, Math.sin(a) * ir * 0.4); g.lineTo(ix + Math.cos(a) * ir * 0.95, Math.sin(a) * ir * 0.95); g.stroke(); }
    g.fillStyle = '#050505'; g.beginPath(); g.arc(ix, 0, ir * (0.42 + 0.05 * Math.sin(t / 400)), 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ix - ir * 0.3, -ir * 0.3, ir * 0.14, 0, 7); g.fill(); g.beginPath(); g.arc(ix + ir * 0.25, ir * 0.25, ir * 0.06, 0, 7); g.fill();
    // eyelids closing for a blink
    g.fillStyle = '#e3b994'; g.fillRect(-w / 2, -h, w, h * 0.4 + lid * h * 0.62); g.fillRect(-w / 2, h * 0.6 - lid * h * 0.6, w, h);
    if (lid > 0.05) { g.strokeStyle = '#3a2416'; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(-w / 2, -h * 0.6 + lid * h * 0.62); g.lineTo(w / 2, -h * 0.6 + lid * h * 0.62); g.stroke(); }
    g.restore();
    g.strokeStyle = '#3a2416'; g.lineWidth = 4 * S; almond(); g.stroke();
    g.lineWidth = 3 * S; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const u = (i + 1) / 10, px = -w / 2 + u * w, py = -Math.sin(u * Math.PI) * h * 0.56 * (1 - lid); g.beginPath(); g.moveTo(px, py); g.lineTo(px + (u - 0.5) * w * 0.12, py - h * 0.16 * (lid > 0.8 ? -0.6 : 1)); g.stroke(); }
    g.strokeStyle = 'rgba(90,50,30,.4)'; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(-w * 0.45, -h * 0.25); g.bezierCurveTo(-w * 0.2, -h * 0.85, w * 0.2, -h * 0.85, w * 0.45, -h * 0.25); g.stroke();
    g.restore();
  }

  // ---------- popcorn machine: kernels popping inside and spilling out ----------
  function kernelSprite() {
    const k = 'kernel'; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d');
    for (const [px, py, r, col] of [[24, 26, 12, '#fffaf0'], [15, 20, 9, '#fffdf7'], [32, 18, 10, '#fff8e8'], [20, 33, 8, '#fff3d6'], [31, 31, 9, '#fffaf0']]) { x.fillStyle = col; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
    x.fillStyle = 'rgba(240,190,80,.75)'; x.beginPath(); x.arc(26, 30, 4, 0, 7); x.fill(); x.fillStyle = 'rgba(210,170,110,.35)'; x.beginPath(); x.arc(30, 22, 6, 0, 7); x.fill();
    return (sprites[k] = c);
  }
  function popcorn(st, t, dt, I, dur) {
    const k = dt / 16, w = Math.min(W * 0.6, H * 0.36), h = w * 1.35, cx = W / 2, by = H * 0.86, top = by - h, rise = ease(t / 500), yo = (1 - rise) * h * 1.3;
    if (!st.k) { st.k = []; st.out = []; }
    const glass = [cx - w * 0.42, top + h * 0.2 + yo, w * 0.84, h * 0.45];
    // pops inside the glass case, faster and faster
    const rate = st.rm ? 0.15 : clamp(0.15 + t / 2500, 0.15, 0.9);
    if (t > 400 && t < dur - 1000 && Math.random() < rate) { st.k.push({ x: glass[0] + rand(0.15, 0.85) * glass[2], y: glass[1] + glass[3] * 0.3, vx: rand(-3, 3) * S, vy: -rand(4, 9) * S, r: rand(0, 6), s: rand(14, 22) * S }); if (onEvent && (!st.lp || t - st.lp > 70)) { st.lp = t; onEvent('popk'); } }
    // and spills out the open door onto the floor
    if (t > 1300 && t < dur - 800 && Math.random() < rate * 0.8) st.out.push({ x: cx + w * 0.42, y: glass[1] + glass[3] * 0.85, vx: rand(1, 6) * S * (Math.random() < 0.5 ? 1 : 0.4), vy: -rand(0, 4) * S, r: rand(0, 6), s: rand(14, 22) * S, rest: false });
    if (t > 1300 && t < dur - 800 && Math.random() < rate * 0.6) st.out.push({ x: cx - w * 0.42, y: glass[1] + glass[3] * 0.85, vx: -rand(1, 6) * S, vy: -rand(0, 4) * S, r: rand(0, 6), s: rand(14, 22) * S, rest: false });
    g.save(); g.globalAlpha = I;
    // cart
    g.fillStyle = '#b3141d'; g.beginPath(); g.roundRect(cx - w * 0.5, top + h * 0.66 + yo, w, h * 0.34, 8 * S); g.fill();
    g.fillStyle = '#ffd23f'; g.fillRect(cx - w * 0.5, top + h * 0.66 + yo, w, h * 0.03);
    g.fillStyle = '#7d0d14'; g.beginPath(); g.roundRect(cx - w * 0.36, top + h * 0.74 + yo, w * 0.72, h * 0.2, 6 * S); g.fill();
    g.fillStyle = '#ffd23f'; g.font = FONT(900, w * 0.1); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TXT.popcorn, cx, top + h * 0.84 + yo);
    // glass case and the popcorn piling up inside
    const pile = clamp((t - 400) / 3000, 0, 1) * glass[3] * 0.5, sp = kernelSprite();
    g.save(); g.beginPath(); g.rect(...glass); g.clip();
    g.fillStyle = 'rgba(255,240,200,.18)'; g.fillRect(...glass);
    const pr = rng(4); for (let i = 0; i < 70 * (pile / (glass[3] * 0.5) || 0); i++) { const px = glass[0] + pr() * glass[2], py = glass[1] + glass[3] - pr() * pile; g.drawImage(sp, px - 10 * S, py - 10 * S, 20 * S, 20 * S); }
    // the kettle
    const kx = cx, ky = glass[1] + glass[3] * 0.25, tip = t > 2500 ? Math.sin(t / 300) * 0.25 : 0;
    g.save(); g.translate(kx, ky); g.rotate(tip); g.fillStyle = '#9aa1ab'; g.beginPath(); g.moveTo(-w * 0.18, -w * 0.06); g.lineTo(w * 0.18, -w * 0.06); g.lineTo(w * 0.15, w * 0.12); g.lineTo(-w * 0.15, w * 0.12); g.closePath(); g.fill(); g.fillStyle = '#c9ced6'; g.fillRect(-w * 0.18, -w * 0.08, w * 0.36, w * 0.04); g.restore();
    g.strokeStyle = '#9aa1ab'; g.lineWidth = 3 * S; g.beginPath(); g.moveTo(kx, glass[1]); g.lineTo(kx, ky - w * 0.06); g.stroke();
    for (const p of st.k) { p.vy += 0.35 * S * k; p.x += p.vx * k; p.y += p.vy * k; p.r += 0.15 * k; if (p.x < glass[0] + 8 * S || p.x > glass[0] + glass[2] - 8 * S) p.vx *= -1;
      if (p.y > glass[1] + glass[3] - pile - 6 * S) { p.dead = true; continue; } g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.drawImage(sp, -p.s / 2, -p.s / 2, p.s, p.s); g.restore(); }
    st.k = st.k.filter(p => !p.dead);
    const gl = g.createLinearGradient(glass[0], 0, glass[0] + glass[2], 0); gl.addColorStop(0, 'rgba(255,255,255,.25)'); gl.addColorStop(0.15, 'rgba(255,255,255,0)'); gl.addColorStop(0.8, 'rgba(255,255,255,0)'); gl.addColorStop(0.9, 'rgba(255,255,255,.15)'); g.fillStyle = gl; g.fillRect(...glass);
    g.restore();
    g.strokeStyle = '#ffd23f'; g.lineWidth = 5 * S; g.strokeRect(...glass); g.beginPath(); g.moveTo(cx, glass[1]); g.lineTo(cx, glass[1] + glass[3]); g.lineWidth = 2 * S; g.stroke();
    // roof and sign
    g.fillStyle = '#b3141d'; g.beginPath(); g.moveTo(cx - w * 0.5, glass[1]); g.lineTo(cx - w * 0.4, top + yo); g.lineTo(cx + w * 0.4, top + yo); g.lineTo(cx + w * 0.5, glass[1]); g.closePath(); g.fill();
    g.fillStyle = '#ffd23f'; g.fillRect(cx - w * 0.5, glass[1] - h * 0.02, w, h * 0.025);
    g.fillStyle = '#fff'; g.font = FONT(900, w * 0.11); g.fillText(TXT.popcorn, cx, top + h * 0.1 + yo);
    // wheels
    g.fillStyle = '#222'; for (const s of [-1, 1]) { g.beginPath(); g.arc(cx + s * w * 0.36, by + yo, w * 0.07, 0, 7); g.fill(); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(cx + s * w * 0.36, by + yo, w * 0.025, 0, 7); g.fill(); g.fillStyle = '#222'; }
    // spilled popcorn bouncing on the floor
    for (const p of st.out) { if (!p.rest) { p.vy += 0.4 * S * k; p.x += p.vx * k; p.y += p.vy * k; p.r += p.vx * 0.02 * k; if (p.y > H * 0.94) { p.y = H * 0.94; p.vy *= -0.35; p.vx *= 0.6; if (Math.abs(p.vy) < 1 * S) p.rest = true; } }
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.drawImage(sp, -p.s / 2, -p.s / 2, p.s, p.s); g.restore(); }
    g.restore();
  }

  const DRAW = { waiting, micdrop, facepalm, cringe, lol, jawdrop, spittake, sus, crown, trophy, airhorn, spotlight, rocket, disco, pie, snowball, waterballoon, plane, chicken, tumbleweed, crickets, slowclap, rainbow, sunshine, tornado, lightning, fog, shootingstars, kiss, letter, hug, candy, cake, pinata, poppers, pizza, angry, eye, popcorn, tomatoes, zip, boo, heartbeat, roses, cupid, crack, brain, check, rain, asteroids, tears, moneygun, money, bubbles, fire, freeze, storm, fireworks, gold, neon, hail, balloons, flowers, feathers, confetti, champagne, egg, leaves, butterflies, dragonflies, bees, stop, slow, red: light('red'), yellow: light('yellow'), green: light('green') };
  function play(kind) {
    const K = KINDS[kind]; if (!K) return false;
    canvas();
    if (run) { cancelAnimationFrame(run.raf); finish(run.st); }
    const st = { rm: reduce() }, t0 = performance.now(); let last = t0;
    run = { kind, raf: 0, st };
    cv.hidden = false;
    const step = now => {
      const t = now - t0, dt = Math.min(50, now - last); last = now;
      if (W !== window.innerWidth || H !== window.innerHeight) canvas();
      g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
      if (t >= K.dur) { cv.hidden = true; run = null; finish(st); return; }
      const I = env(t, K.dur, kind === 'freeze' ? 500 : 350, kind === 'fire' ? 1100 : 900);
      try { DRAW[kind](st, t, dt, I, K.dur); } catch (_) {}
      run.raf = requestAnimationFrame(step);
    };
    run.raf = requestAnimationFrame(step);
    return true;
  }
  function finish(st) { warp(''); if (st && st.cleanup) { try { st.cleanup(); } catch (_) {} st.cleanup = null; } }
  function halt() { if (run) { cancelAnimationFrame(run.raf); finish(run.st); run = null; } if (cv) { g.clearRect(0, 0, W, H); cv.hidden = true; } }
  window.TelegrfLive = { KINDS, GROUPS: ['reactions', 'hype', 'petty', 'love', 'party', 'mood', 'nature'], play, stop: halt, text: TXT, get playing() { return run ? run.kind : null; }, _draw: DRAW, onEvent: fn => { onEvent = fn; } };
})();
