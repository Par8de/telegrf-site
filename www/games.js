/* Telegrf game mode: a big shared board beside the call.
   Checkers, Chess, Four in a Row, Word Tiles, Tic-tac-toe, Trivia, Would You Rather, Truth or Dare.
   The person who starts a game is its host: everyone sends moves to the host, the host checks them
   against the rules and passes them on in order, so every screen replays exactly the same game. */
(() => {
  'use strict';
  let B = null;                                   // the bridge to app.js (set by init)
  const T = (s, ...a) => B ? B.T(s, ...a) : s;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (cls, txt, fn, label) => { const b = el('button', cls, txt); b.type = 'button'; if (label) b.setAttribute('aria-label', label); if (fn) b.addEventListener('click', fn); return b; };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = (html, vb, cls) => { const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', vb || '0 0 100 100'); if (cls) s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = html; return s; };
  function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const shuffled = (n, r) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const PCOL = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f06595'];

  // ---------- tiny sounds, made on this device ----------
  let ac = null;
  function tone(kind) {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const notes = kind === 'win' ? [[523, 0], [659, .1], [784, .2], [1047, .3]] : kind === 'bad' ? [[220, 0]] : kind === 'drop' ? [[330, 0], [262, .05]] : [[700, 0]];
      for (const [f, t] of notes) {
        const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + t;
        o.type = kind === 'tick' ? 'triangle' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(kind === 'win' ? 0.12 : 0.08, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 'win' ? 0.35 : 0.12));
        o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.4);
      }
    } catch (_) {}
  }

  // =====================================================================
  // Tic-tac-toe
  // =====================================================================
  const LINES3 = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const TTT = {
    name: 'Tic-tac-toe', kind: 'duel', icon: 'ttt',
    init: () => ({ b: Array(9).fill(-1), turn: 0, over: null, line: null, last: -1 }),
    turnOf: S => S.over ? null : S.turn,
    legal: (S, p, m) => !S.over && p === S.turn && Number.isInteger(m.i) && m.i >= 0 && m.i < 9 && S.b[m.i] < 0,
    apply(S, p, m) {
      S.b[m.i] = p; S.last = m.i; S.turn = 1 - p;
      for (const l of LINES3) if (l.every(i => S.b[i] === p)) { S.over = { win: p }; S.line = l; return 'win'; }
      if (S.b.every(v => v >= 0)) { S.over = { tie: 1 }; return 'end'; }
      return 'tick';
    },
    render(root, S, v) {
      const bd = el('div', 'gm-board gm-ttt'); bd.style.setProperty('--n', 3);
      S.b.forEach((x, i) => {
        const c = btn('gm-tttcell' + (S.line && S.line.includes(i) ? ' win' : '') + (i === S.last ? ' last' : ''), '', () => v.act({ i }), T('Square {0}', i + 1));
        if (x === 0) c.append(svg('<path d="M24 24 76 76M76 24 24 76" stroke="url(#gx)" stroke-width="13" stroke-linecap="round" fill="none"/><defs><linearGradient id="gx" x1="0" x2="1"><stop offset="0" stop-color="#ff8787"/><stop offset="1" stop-color="#f03e3e"/></linearGradient></defs>'));
        else if (x === 1) c.append(svg('<circle cx="50" cy="50" r="27" stroke="url(#go)" stroke-width="12" fill="none"/><defs><linearGradient id="go" x1="0" x2="1"><stop offset="0" stop-color="#74c0fc"/><stop offset="1" stop-color="#1c7ed6"/></linearGradient></defs>'));
        c.disabled = x >= 0 || S.over || v.me !== S.turn; bd.append(c);
      });
      root.append(bd);
    },
  };

  // =====================================================================
  // Four in a Row (7 columns, 6 rows)
  // =====================================================================
  const C4W = 7, C4H = 6;
  const C4 = {
    name: 'Four in a Row', kind: 'duel', icon: 'c4',
    init: () => ({ b: Array(C4W * C4H).fill(-1), turn: 0, over: null, line: null, last: -1 }),
    turnOf: S => S.over ? null : S.turn,
    drop: (S, c) => { for (let r = C4H - 1; r >= 0; r--) if (S.b[r * C4W + c] < 0) return r * C4W + c; return -1; },
    legal: (S, p, m) => !S.over && p === S.turn && Number.isInteger(m.c) && m.c >= 0 && m.c < C4W && C4.drop(S, m.c) >= 0,
    apply(S, p, m) {
      const i = C4.drop(S, m.c); S.b[i] = p; S.last = i; S.turn = 1 - p;
      const at = (r, c) => r >= 0 && r < C4H && c >= 0 && c < C4W ? S.b[r * C4W + c] : -2, r0 = Math.floor(i / C4W), c0 = i % C4W;
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const line = [i];
        for (let k = 1; at(r0 + dr * k, c0 + dc * k) === p; k++) line.push((r0 + dr * k) * C4W + c0 + dc * k);
        for (let k = 1; at(r0 - dr * k, c0 - dc * k) === p; k++) line.push((r0 - dr * k) * C4W + c0 - dc * k);
        if (line.length >= 4) { S.over = { win: p }; S.line = line; return 'win'; }
      }
      if (S.b.every(v => v >= 0)) { S.over = { tie: 1 }; return 'end'; }
      return 'drop';
    },
    render(root, S, v) {
      const wrap = el('div', 'gm-board gm-c4'); wrap.style.setProperty('--w', C4W); wrap.style.setProperty('--h', C4H);
      const can = !S.over && v.me === S.turn;
      for (let c = 0; c < C4W; c++) {
        const col = btn('gm-c4col', '', () => v.act({ c }), T('Column {0}', c + 1)); col.disabled = !can || C4.drop(S, c) < 0;
        col.style.setProperty('--hover', can ? PCOL[v.me === 1 ? 3 : 0] : 'transparent');
        for (let r = 0; r < C4H; r++) {
          const i = r * C4W + c, x = S.b[i], hole = el('span', 'gm-c4hole');
          if (x >= 0) { const d = el('span', 'gm-disc p' + x + (S.line && S.line.includes(i) ? ' win' : '') + (i === S.last ? ' drop' : '')); d.style.setProperty('--r', r + 1); hole.append(d); }
          col.append(hole);
        }
        wrap.append(col);
      }
      root.append(wrap);
    },
  };

  // =====================================================================
  // Checkers (8x8, captures are required, multi-jumps, kings)
  // player 0 = red at the bottom moving up, player 1 = black at the top moving down
  // =====================================================================
  const CK = {
    name: 'Checkers', kind: 'duel', icon: 'ck',
    init() { const b = Array(64).fill(0); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) { if (r < 3) b[r * 8 + c] = 3; else if (r > 4) b[r * 8 + c] = 1; } return { b, turn: 0, chain: -1, over: null, last: null, free: true, started: false }; },   // v104: jumps are optional unless a player turns on "Must jump"
    owner: x => x === 1 || x === 2 ? 0 : x === 3 || x === 4 ? 1 : -1,
    king: x => x === 2 || x === 4,
    dirs(x) { const k = CK.king(x), o = CK.owner(x); return k ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : o === 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]; },
    movesFrom(S, f, capOnly) {
      const x = S.b[f], o = CK.owner(x), r = f >> 3, c = f & 7, out = [];
      for (const [dr, dc] of CK.dirs(x)) {
        const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc;
        if (r2 >= 0 && r2 < 8 && c2 >= 0 && c2 < 8 && CK.owner(S.b[r1 * 8 + c1]) === 1 - o && S.b[r2 * 8 + c2] === 0) out.push({ f, t: r2 * 8 + c2, cap: r1 * 8 + c1 });
        if (!capOnly && r1 >= 0 && r1 < 8 && c1 >= 0 && c1 < 8 && S.b[r1 * 8 + c1] === 0) out.push({ f, t: r1 * 8 + c1 });
      }
      return out;
    },
    allMoves(S, p) {
      if (S.chain >= 0) return CK.movesFrom(S, S.chain, true).filter(m => m.cap != null);
      let all = []; for (let i = 0; i < 64; i++) if (CK.owner(S.b[i]) === p) all = all.concat(CK.movesFrom(S, i, false));
      const caps = all.filter(m => m.cap != null); return caps.length && !S.free ? caps : all;
    },
    turnOf: S => S.over ? null : S.turn,
    legal(S, p, m) {
      if (S.over || p < 0) return false;
      if (m.rule) return !S.started;                                   // the jump rule can be changed until the first move
      if (m.stop) return p === S.turn && S.chain >= 0 && !!S.free;     // stop a run of jumps (when jumps are optional)
      return p === S.turn && CK.allMoves(S, p).some(x => x.f === m.f && x.t === m.t);
    },
    apply(S, p, m) {
      if (m.rule) { S.free = !m.force; return 'tick'; }
      if (m.stop) {
        S.chain = -1; S.turn = 1 - p;
        if (!CK.allMoves(S, 1 - p).length) { S.over = { win: p }; return 'win'; }
        return 'tick';
      }
      S.started = true;
      const mv = CK.allMoves(S, p).find(x => x.f === m.f && x.t === m.t);
      let x = S.b[mv.f]; S.b[mv.f] = 0; if (mv.cap != null) S.b[mv.cap] = 0;
      const crowned = !CK.king(x) && ((p === 0 && mv.t < 8) || (p === 1 && mv.t >= 56)); if (crowned) x = p === 0 ? 2 : 4;
      S.b[mv.t] = x; S.last = { f: mv.f, t: mv.t, cap: mv.cap };
      S.chain = -1;
      if (mv.cap != null && !crowned && CK.movesFrom(S, mv.t, true).length) S.chain = mv.t;   // keep jumping with the same piece
      else S.turn = 1 - p;
      const left = q => S.b.some(v => CK.owner(v) === q);
      if (!left(1 - p) || (S.chain < 0 && !CK.allMoves(S, 1 - p).length)) { S.over = { win: p }; return 'win'; }
      return mv.cap != null ? 'drop' : 'tick';
    },
    render(root, S, v) {
      const flip = v.me === 1, bd = el('div', 'gm-board gm-ck'), mine = !S.over && v.me === S.turn;
      const moves = mine ? CK.allMoves(S, v.me) : [], sel = v.local.sel;
      const from = new Set(moves.map(m => m.f)), to = new Set(moves.filter(m => m.f === sel).map(m => m.t));
      for (let k = 0; k < 64; k++) {
        const i = flip ? 63 - k : k, r = i >> 3, c = i & 7, dark = (r + c) % 2 === 1;
        const sq = btn('gm-sq ' + (dark ? 'd' : 'l') + (S.last && (S.last.f === i || S.last.t === i) ? ' last' : '') + (sel === i ? ' sel' : '') + (to.has(i) ? ' to' : '') + (from.has(i) && sel !== i ? ' can' : ''), '', null);
        sq.disabled = !mine || !(from.has(i) || to.has(i));
        sq.addEventListener('click', () => { if (to.has(i)) { v.local.sel = -1; v.act({ f: sel, t: i }); } else if (from.has(i)) { v.local.sel = i; v.redraw(); } });
        const x = S.b[i];
        if (x) { const pc = el('span', 'gm-ckp ' + (CK.owner(x) === 0 ? 'red' : 'blk') + (S.last && S.last.t === i ? ' moved' : '')); if (CK.king(x)) pc.append(svg('<path d="M22 64 16 34 34 48 50 26 66 48 84 34 78 64Z" fill="#ffd43b" stroke="#a87b00" stroke-width="3" stroke-linejoin="round"/><rect x="22" y="66" width="56" height="9" rx="3" fill="#ffd43b" stroke="#a87b00" stroke-width="3"/>', '0 0 100 100', 'gm-crown')); sq.append(pc); }
        bd.append(sq);
      }
      if (mine && S.chain >= 0 && sel !== S.chain) { v.local.sel = S.chain; setTimeout(v.redraw, 0); }
      root.append(bd);
    },
  };

  // =====================================================================
  // Chess (full rules: castling, en passant, promotion, check, checkmate, stalemate)
  // board index 0 = a8 ... 63 = h1. White (player 0) uses capital letters.
  // =====================================================================
  const CH_START = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
  const isW = p => p !== '.' && p === p.toUpperCase(), colorOf = p => p === '.' ? null : isW(p) ? 'w' : 'b';
  const N_OFF = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], K_OFF = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  function chAttacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7, at = (rr, cc) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? b[rr * 8 + cc] : null;
    const pr = by === 'w' ? r + 1 : r - 1, P = by === 'w' ? 'P' : 'p';
    if (at(pr, c - 1) === P || at(pr, c + 1) === P) return true;
    const own = s => by === 'w' ? s.toUpperCase() : s.toLowerCase();
    for (const [dr, dc] of N_OFF) if (at(r + dr, c + dc) === own('n')) return true;
    for (const [dr, dc] of K_OFF) if (at(r + dr, c + dc) === own('k')) return true;
    for (const [dirs, set] of [[DIAG, 'bq'], [ORTH, 'rq']]) for (const [dr, dc] of dirs) {
      for (let k = 1; ; k++) { const x = at(r + dr * k, c + dc * k); if (x == null) break; if (x !== '.') { if (colorOf(x) === by && set.includes(x.toLowerCase())) return true; break; } }
    }
    return false;
  }
  function chPseudo(S, col) {
    const b = S.b, out = [], at = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8 ? b[r * 8 + c] : null;
    for (let f = 0; f < 64; f++) {
      const p = b[f]; if (colorOf(p) !== col) continue;
      const r = f >> 3, c = f & 7, t = p.toLowerCase(), add = (rr, cc, extra) => out.push(Object.assign({ f, t: rr * 8 + cc }, extra || {}));
      if (t === 'p') {
        const d = col === 'w' ? -1 : 1, start = col === 'w' ? 6 : 1, last = col === 'w' ? 0 : 7;
        const push = (rr, cc, x) => { if (rr === last) for (const pr of 'qrbn') add(rr, cc, Object.assign({ pr }, x)); else add(rr, cc, x); };
        if (at(r + d, c) === '.') { push(r + d, c); if (r === start && at(r + 2 * d, c) === '.') add(r + 2 * d, c, { dbl: 1 }); }
        for (const dc of [-1, 1]) { const x = at(r + d, c + dc); if (x && x !== '.' && colorOf(x) !== col) push(r + d, c + dc); if (S.ep === (r + d) * 8 + c + dc) add(r + d, c + dc, { ep: 1 }); }
      } else if (t === 'n' || t === 'k') {
        for (const [dr, dc] of t === 'n' ? N_OFF : K_OFF) { const x = at(r + dr, c + dc); if (x && (x === '.' || colorOf(x) !== col)) add(r + dr, c + dc); }
        if (t === 'k') {
          const home = col === 'w' ? 60 : 4, opp = col === 'w' ? 'b' : 'w';
          if (f === home && !chAttacked(b, f, opp)) {
            const R = col === 'w' ? 'R' : 'r';
            if (S.cas[col + 'k'] && b[f + 1] === '.' && b[f + 2] === '.' && b[f + 3] === R && !chAttacked(b, f + 1, opp) && !chAttacked(b, f + 2, opp)) add(r, c + 2, { castle: 'k' });
            if (S.cas[col + 'q'] && b[f - 1] === '.' && b[f - 2] === '.' && b[f - 3] === '.' && b[f - 4] === R && !chAttacked(b, f - 1, opp) && !chAttacked(b, f - 2, opp)) add(r, c - 2, { castle: 'q' });
          }
        }
      } else {
        for (const [dr, dc] of t === 'b' ? DIAG : t === 'r' ? ORTH : DIAG.concat(ORTH)) for (let k = 1; ; k++) {
          const x = at(r + dr * k, c + dc * k); if (x == null) break; if (x === '.') { add(r + dr * k, c + dc * k); continue; } if (colorOf(x) !== col) add(r + dr * k, c + dc * k); break;
        }
      }
    }
    return out;
  }
  function chDo(S, m) {   // plays a move on S (no checks)
    const b = S.b, p = b[m.f], col = colorOf(p);
    let cap = b[m.t] !== '.' ? b[m.t] : null;
    b[m.t] = m.pr ? (col === 'w' ? m.pr.toUpperCase() : m.pr) : p; b[m.f] = '.';
    if (m.ep) { const s = m.t + (col === 'w' ? 8 : -8); cap = b[s]; b[s] = '.'; }
    if (m.castle === 'k') { b[m.t - 1] = b[m.t + 1]; b[m.t + 1] = '.'; }
    if (m.castle === 'q') { b[m.t + 1] = b[m.t - 2]; b[m.t - 2] = '.'; }
    S.ep = m.dbl ? (m.f + m.t) / 2 : -1;
    if (p.toLowerCase() === 'k') { S.cas[col + 'k'] = S.cas[col + 'q'] = false; }
    for (const [sq, key] of [[63, 'wk'], [56, 'wq'], [7, 'bk'], [0, 'bq']]) if (m.f === sq || m.t === sq) S.cas[key] = false;
    S.turn = col === 'w' ? 'b' : 'w';
    return cap;
  }
  const chClone = S => ({ b: S.b.slice(), turn: S.turn, cas: Object.assign({}, S.cas), ep: S.ep });
  function chLegal(S) {
    const col = S.turn, opp = col === 'w' ? 'b' : 'w';
    return chPseudo(S, col).filter(m => { const s = chClone(S); chDo(s, m); return !chAttacked(s.b, s.b.indexOf(col === 'w' ? 'K' : 'k'), opp); });
  }
  const CH = {
    name: 'Chess', kind: 'duel', icon: 'ch',
    init: () => ({ b: CH_START.split(''), turn: 'w', cas: { wk: true, wq: true, bk: true, bq: true }, ep: -1, over: null, last: null, check: -1, taken: { w: [], b: [] } }),
    turnOf: S => S.over ? null : S.turn === 'w' ? 0 : 1,
    legal(S, p, m) {
      if (S.over) return false;
      if (m.resign) return p === 0 || p === 1;
      if (p !== CH.turnOf(S)) return false;
      return chLegal(S).some(x => x.f === m.f && x.t === m.t && (x.pr || null) === (m.pr || null));
    },
    apply(S, p, m) {
      if (m.resign) { S.over = { win: 1 - p, resign: 1 }; return 'end'; }
      const mv = chLegal(S).find(x => x.f === m.f && x.t === m.t && (x.pr || null) === (m.pr || null));
      const cap = chDo(S, mv); if (cap) S.taken[colorOf(cap)].push(cap);
      S.last = { f: mv.f, t: mv.t };
      const opp = S.turn, inCheck = chAttacked(S.b, S.b.indexOf(opp === 'w' ? 'K' : 'k'), opp === 'w' ? 'b' : 'w');
      S.check = inCheck ? S.b.indexOf(opp === 'w' ? 'K' : 'k') : -1;
      const replies = chLegal(S);
      if (!replies.length) { S.over = inCheck ? { win: p, mate: 1 } : { tie: 1, stale: 1 }; return inCheck ? 'win' : 'end'; }
      const rest = S.b.filter(x => x !== '.' && x.toLowerCase() !== 'k');
      if (!rest.length || (rest.length === 1 && 'nb'.includes(rest[0].toLowerCase()))) { S.over = { tie: 1 }; return 'end'; }
      return cap ? 'drop' : 'tick';
    },
    render(root, S, v) {
      const flip = v.me === 1, mine = !S.over && v.me === CH.turnOf(S), bd = el('div', 'gm-board gm-ch');
      const moves = mine ? chLegal(S) : [], sel = v.local.sel;
      const from = new Set(moves.map(m => m.f)), to = new Map(); for (const m of moves) if (m.f === sel && !to.has(m.t)) to.set(m.t, m);
      for (let k = 0; k < 64; k++) {
        const i = flip ? 63 - k : k, r = i >> 3, c = i & 7, light = (r + c) % 2 === 0, x = S.b[i];
        const sq = btn('gm-sq ' + (light ? 'l' : 'd') + (S.last && (S.last.f === i || S.last.t === i) ? ' last' : '') + (sel === i ? ' sel' : '') + (to.has(i) ? (x !== '.' ? ' cap' : ' to') : '') + (S.check === i ? ' check' : ''), '', null);
        sq.disabled = !mine || !(from.has(i) || to.has(i));
        sq.addEventListener('click', () => {
          if (to.has(i)) { const m = to.get(i); v.local.sel = -1; if (m.pr) v.promote(col => v.act({ f: sel, t: i, pr: col })); else v.act({ f: sel, t: i }); }
          else if (from.has(i)) { v.local.sel = sel === i ? -1 : i; v.redraw(); }
        });
        if (k % 8 === 0) sq.append(el('i', 'gm-rank', String(8 - r)));
        if (k >= 56) sq.append(el('i', 'gm-file', 'abcdefgh'[c]));
        if (x !== '.') sq.append(chPiece(x, S.last && S.last.t === i));
        bd.append(sq);
      }
      root.append(bd);
      const tk = el('div', 'gm-taken');
      for (const side of ['b', 'w']) { const row = el('span', ''); for (const x of S.taken[side]) row.append(chPiece(x, false, true)); tk.append(row); }
      root.append(tk);
    },
  };
  // the pieces: original shapes, drawn here
  const PIECE = {
    p: '<circle cx="50" cy="30" r="12"/><path d="M38 46h24l6 30H32Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
    r: '<path d="M30 20h9v8h7v-8h8v8h7v-8h9v18l-6 6v28H36V44l-6-6Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
    n: '<path d="M34 76c2-14 8-22 16-28-8 2-14 6-20 4-6-2-6-10 0-16 8-8 14-14 22-18l4-8 4 8c12 4 20 16 20 34 0 10-2 18-4 24Z"/><circle cx="46" cy="34" r="3" class="eye"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
    b: '<circle cx="50" cy="14" r="6"/><path d="M50 20c12 8 18 18 18 28 0 10-6 16-12 18H44c-6-2-12-8-12-18 0-10 6-20 18-28Z"/><path d="M54 30 46 44" class="cut"/><path d="M38 66h24l4 10H34Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
    q: '<circle cx="18" cy="26" r="6"/><circle cx="34" cy="18" r="6"/><circle cx="50" cy="14" r="6"/><circle cx="66" cy="18" r="6"/><circle cx="82" cy="26" r="6"/><path d="M20 32l12 30 6-34 12 30 12-30 6 34 12-30-6 44H26Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
    k: '<path d="M46 6h8v8h8v8h-8v8h-8v-8h-8v-8h8Z"/><path d="M50 32c-14 0-26 8-26 20 0 8 6 16 10 24h32c4-8 10-16 10-24 0-12-12-20-26-20Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/>',
  };
  function chPiece(x, moved, small) {
    const w = isW(x), s = svg(PIECE[x.toLowerCase()], '0 0 100 100', 'gm-piece ' + (w ? 'w' : 'b') + (moved ? ' moved' : '') + (small ? ' small' : ''));
    s.setAttribute('role', 'img'); return s;
  }

  // =====================================================================
  // Word Tiles: an original crossword tile game. 13x13 board, 7 tiles each, up to 4 players.
  // No dictionary: everyone at the table keeps it honest.
  // =====================================================================
  const WN = 13, WMID = 6;
  const WT_SET = { A: [7, 1], B: [2, 4], C: [2, 3], D: [3, 2], E: [9, 1], F: [2, 4], G: [2, 3], H: [2, 3], I: [7, 1], J: [1, 9], K: [1, 6], L: [3, 2], M: [2, 3], N: [5, 1], O: [6, 1], P: [2, 3], Q: [1, 10], R: [5, 1], S: [4, 1], T: [5, 1], U: [3, 2], V: [1, 5], W: [2, 4], X: [1, 8], Y: [2, 4], Z: [1, 9], '?': [2, 0] };
  const WT_VAL = l => (WT_SET[l] || [0, 0])[1];
  const WT_BONUS = (() => {   // 'W3' triple word, 'W2' double word, 'L3' triple letter, 'L2' double letter (an original layout)
    const g = Array(WN * WN).fill(''), put = (r, c, k) => { for (const [a, b] of [[r, c], [c, r]]) for (const [x, y] of [[a, b], [a, WN - 1 - b], [WN - 1 - a, b], [WN - 1 - a, WN - 1 - b]]) g[x * WN + y] = k; };
    for (const [r, c] of [[0, 0], [0, 6]]) put(r, c, 'W3');
    for (const [r, c] of [[1, 1], [2, 2], [3, 3]]) put(r, c, 'W2');
    for (const [r, c] of [[1, 5], [5, 5]]) put(r, c, 'L3');
    for (const [r, c] of [[0, 3], [2, 6], [4, 4], [3, 7]]) put(r, c, 'L2');
    g[WMID * WN + WMID] = 'W2'; return g;
  })();
  const WT = {
    name: 'Word Tiles', kind: 'word', icon: 'wt', min: 2, max: 4,
    init(n, r) {
      const bag = []; for (const [l, [k]] of Object.entries(WT_SET)) for (let i = 0; i < k; i++) bag.push(l);
      const order = shuffled(bag.length, r), b2 = order.map(i => bag[i]);
      const S = { b: Array(WN * WN).fill(null), bag: b2, racks: [], score: Array(n).fill(0), turn: 0, passes: 0, over: null, last: [], log: [] };
      for (let p = 0; p < n; p++) S.racks.push(b2.splice(0, 7));
      return S;
    },
    turnOf: S => S.over ? null : S.turn,
    // the words a placement makes, with their scores (null if the placement isn't allowed)
    words(S, tiles) {
      if (!tiles.length || tiles.length > 7) return null;
      const b = S.b.slice(), seen = new Set();
      for (const t of tiles) { if (!(t.i >= 0 && t.i < WN * WN) || b[t.i] || seen.has(t.i)) return null; seen.add(t.i); b[t.i] = { l: t.l, v: t.bl ? 0 : WT_VAL(t.l), n: 1 }; }
      const rs = new Set(tiles.map(t => Math.floor(t.i / WN))), cs = new Set(tiles.map(t => t.i % WN));
      if (rs.size > 1 && cs.size > 1) return null;
      const horiz = rs.size === 1 && (tiles.length > 1 || [-1, 1].some(d => { const c = tiles[0].i % WN + d; return c >= 0 && c < WN && b[tiles[0].i + d]; }));
      const step = horiz ? 1 : WN, line = i => horiz ? Math.floor(i / WN) : i % WN;
      const idx = tiles.map(t => t.i).sort((a, c) => a - c);
      for (let i = idx[0]; i <= idx[idx.length - 1]; i += step) if (!b[i]) return null;    // no gaps
      const empty = S.b.every(x => !x);
      if (empty && !seen.has(WMID * WN + WMID)) return null;
      const wordAt = (i, st) => {
        let s = i; while (s - st >= 0 && line(s - st) === line(i) && b[s - st]) s -= st;
        const cells = []; for (let k = s; k < WN * WN && line(k) === line(i) && b[k]; k += st) cells.push(k);
        return cells;
      };
      const score = cells => { let sum = 0, mult = 1; for (const k of cells) { let v = b[k].v; if (seen.has(k)) { const bo = WT_BONUS[k]; if (bo === 'L2') v *= 2; if (bo === 'L3') v *= 3; if (bo === 'W2') mult *= 2; if (bo === 'W3') mult *= 3; } sum += v; } return sum * mult; };
      const words = [], main = wordAt(idx[0], step);
      if (main.length > 1) words.push(main);
      for (const t of tiles) { const cr = wordAt(t.i, horiz ? WN : 1); if (cr.length > 1) words.push(cr); }
      if (!words.length) return null;
      if (!empty && !words.some(w => w.some(k => !seen.has(k)))) return null;            // must touch what's there
      const out = words.map(w => ({ w: w.map(k => b[k].l).join(''), s: score(w) })), bingo = tiles.length === 7 ? 40 : 0;
      return { words: out, total: out.reduce((a, w) => a + w.s, 0) + bingo, bingo };
    },
    hasTiles(rack, tiles) { const r = rack.slice(); for (const t of tiles) { const k = r.indexOf(t.bl ? '?' : t.l); if (k < 0) return false; r.splice(k, 1); } return true; },
    legal(S, p, m) {
      if (S.over || p !== S.turn) return false;
      if (m.pass) return true;
      if (m.sw) return Array.isArray(m.sw) && m.sw.length >= 1 && m.sw.length <= 7 && S.bag.length >= 7 && WT.hasTiles(S.racks[p], m.sw.map(l => ({ l, bl: l === '?' })));
      if (!Array.isArray(m.pl)) return false;
      const tiles = m.pl.map(t => ({ i: +t.i, l: String(t.l || '').toUpperCase().slice(0, 1), bl: !!t.bl }));
      if (tiles.some(t => !/^[A-Z]$/.test(t.l))) return false;
      return WT.hasTiles(S.racks[p], tiles) && !!WT.words(S, tiles);
    },
    apply(S, p, m) {
      const n = S.racks.length, rack = S.racks[p];
      if (m.pass) { S.passes++; S.log.unshift({ p, pass: 1 }); S.last = []; }
      else if (m.sw) { for (const l of m.sw) rack.splice(rack.indexOf(l), 1); S.bag.push(...m.sw); const r = rng(S.bag.length * 7919 + S.log.length); for (let i = S.bag.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [S.bag[i], S.bag[j]] = [S.bag[j], S.bag[i]]; } rack.push(...S.bag.splice(0, m.sw.length)); S.passes++; S.log.unshift({ p, sw: m.sw.length }); S.last = []; }
      else {
        const tiles = m.pl.map(t => ({ i: +t.i, l: String(t.l).toUpperCase(), bl: !!t.bl })), res = WT.words(S, tiles);
        for (const t of tiles) { S.b[t.i] = { l: t.l, v: t.bl ? 0 : WT_VAL(t.l), bl: t.bl }; rack.splice(rack.indexOf(t.bl ? '?' : t.l), 1); }
        rack.push(...S.bag.splice(0, 7 - rack.length)); S.score[p] += res.total; S.passes = 0; S.last = tiles.map(t => t.i);
        S.log.unshift({ p, words: res.words.map(w => w.w), pts: res.total, bingo: res.bingo });
      }
      S.turn = (p + 1) % n;
      if ((!S.bag.length && !rack.length) || S.passes >= n * 2) {
        let bonus = 0; S.racks.forEach((r, q) => { const v = r.reduce((a, l) => a + WT_VAL(l), 0); S.score[q] -= v; bonus += v; });
        if (!rack.length) S.score[p] += bonus;
        const best = Math.max(...S.score), winners = S.score.map((s, q) => s === best ? q : -1).filter(q => q >= 0);
        S.over = winners.length === 1 ? { win: winners[0] } : { tie: 1 }; return 'win';
      }
      return m.pl ? 'drop' : 'tick';
    },
    render(root, S, v) {
      const L = v.local; L.put = L.put || []; L.order = L.order || null;
      const me = v.me, rack = me >= 0 ? S.racks[me] : [], myTurn = !S.over && me === S.turn;
      // keep the rack order the player chose (shuffle), and drop placements that no longer fit the rack
      if (!L.order || L.order.length !== rack.length || L.rackKey !== rack.join('')) { L.order = rack.map((_, i) => i); L.rackKey = rack.join(''); L.put = []; L.pick = -1; L.swap = null; }
      const used = new Set(L.put.map(t => t.k));
      const bd = el('div', 'gm-board gm-wt'); bd.style.setProperty('--n', WN);
      for (let i = 0; i < WN * WN; i++) {
        const t = S.b[i], pend = L.put.find(x => x.i === i), bo = WT_BONUS[i];
        const sq = btn('gm-wsq' + (bo ? ' ' + bo : '') + (i === WMID * WN + WMID ? ' star' : ''), '', null);
        if (t || pend) {
          const x = t || pend, tile = el('span', 'gm-tile' + (pend ? ' pend' : '') + (S.last.includes(i) ? ' new' : ''));
          tile.append(el('b', '', x.l), el('small', '', (x.bl ? 0 : WT_VAL(x.l)) || ''));
          if (x.bl) tile.classList.add('blank'); sq.append(tile);
        } else if (bo) sq.append(el('em', '', bo === 'W3' ? '3×W' : bo === 'W2' ? (i === WMID * WN + WMID ? '★' : '2×W') : bo === 'L3' ? '3×L' : '2×L'));
        sq.addEventListener('click', () => {
          if (!myTurn || L.swap) return;
          if (pend) { L.put = L.put.filter(x => x !== pend); v.redraw(); return; }
          if (t || L.pick < 0) return;
          const l = rack[L.pick];
          const place = bl => { L.put.push({ i, k: L.pick, l: bl || l, bl: !!bl }); L.pick = -1; v.redraw(); };
          if (l === '?') v.askLetter(place); else place(null);
        });
        sq.disabled = !myTurn; bd.append(sq);
      }
      root.append(bd);
      const prev = L.put.length ? WT.words(S, L.put.map(t => ({ i: t.i, l: t.l, bl: t.bl }))) : null;
      const bar = el('div', 'gm-wtbar');
      const rk = el('div', 'gm-rack');
      for (const k of L.order) {
        const l = rack[k]; if (l == null) continue;
        const sel = L.swap ? L.swap.has(k) : L.pick === k;
        const tb = btn('gm-tile rk' + (sel ? ' pick' : '') + (used.has(k) ? ' used' : '') + (l === '?' ? ' blank' : ''), '', () => {
          if (used.has(k) || !myTurn) return;
          if (L.swap) { L.swap.has(k) ? L.swap.delete(k) : L.swap.add(k); } else L.pick = L.pick === k ? -1 : k;
          v.redraw();
        }, l === '?' ? T('Blank tile') : l);
        tb.append(el('b', '', l === '?' ? '' : l), el('small', '', WT_VAL(l) || ''));
        rk.append(tb);
      }
      bar.append(rk);
      const acts = el('div', 'gm-acts');
      if (myTurn && !L.swap) {
        const play = btn('gm-btn go', prev ? T('Play {0} points', prev.total) : T('Play'), () => { if (!prev) return; v.act({ pl: L.put.map(t => ({ i: t.i, l: t.l, bl: t.bl ? 1 : 0 })) }); L.put = []; });
        play.disabled = !prev; acts.append(play);
        if (L.put.length) acts.append(btn('gm-btn', T('Take back'), () => { L.put = []; v.redraw(); }));
        acts.append(btn('gm-btn', T('Shuffle'), () => { for (let i = L.order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L.order[i], L.order[j]] = [L.order[j], L.order[i]]; } v.redraw(); }));
        if (S.bag.length >= 7) acts.append(btn('gm-btn', T('Swap tiles'), () => { L.put = []; L.pick = -1; L.swap = new Set(); v.redraw(); }));
        acts.append(btn('gm-btn', T('Pass'), () => v.act({ pass: 1 })));
      } else if (myTurn && L.swap) {
        const go = btn('gm-btn go', T('Swap {0}', L.swap.size), () => { v.act({ sw: [...L.swap].map(k => rack[k]) }); L.swap = null; }); go.disabled = !L.swap.size; acts.append(go);
        acts.append(btn('gm-btn', T('Cancel'), () => { L.swap = null; v.redraw(); }));
      }
      if (prev && prev.words.length) acts.append(el('span', 'gm-wtprev', prev.words.map(w => w.w).join(' · ')));
      bar.append(acts);
      const info = el('div', 'gm-wtinfo');
      info.append(el('span', '', T('{0} tiles left', S.bag.length)));
      const lg = S.log[0];
      if (lg) info.append(el('span', '', lg.pass ? T('{0} passed', v.name(lg.p)) : lg.sw ? T('{0} swapped {1} tiles', v.name(lg.p), lg.sw) : T('{0} played {1} for {2}', v.name(lg.p), lg.words.join(', '), lg.pts) + (lg.bingo ? ' ★' : '')));
      bar.append(info);
      root.append(bar);
    },
  };

  // =====================================================================
  // Party games: everyone in the call plays. The host moves things along.
  // =====================================================================
  const party = (name, icon, extra) => Object.assign({ name, kind: 'party', icon, turnOf: () => null }, extra);
  // v120: once everyone has answered, the results show for a few seconds and then the next question comes up by itself
  // (the host's screen moves it along). Anyone can also press Next question then, not only the host.
  let autoKey = '';
  const autoNext = (S, v, ms) => {
    if (v.me !== 0 || !cur) return; const k = cur.id + '/' + S.round; if (autoKey === k) return; autoKey = k;
    const id = cur.id, r = S.round; setTimeout(() => { if (cur && cur.id === id && !cur.S.over && cur.S.round === r) act({ next: 1, r }); }, ms);
  };
  const TRIV = party('Trivia', 'triv', {
    init: (n, r) => ({ order: shuffled(B.content.TRIVIA.length, r), round: 0, ans: {}, score: Array(n).fill(0), reveal: false, n }),
    addPlayer: S => { S.score.push(0); S.n++; },
    legal: (S, p, m) => m.next ? (m.r == null || m.r === S.round) && (p === 0 || (p >= 0 && S.reveal && m.r != null)) : Number.isInteger(m.a) && !S.reveal && p >= 0 && S.ans[p] == null && m.a >= 0 && m.a < 4,
    apply(S, p, m) {
      const q = B.content.TRIVIA[S.order[S.round % S.order.length]];
      if (m.next) { if (!S.reveal) { S.reveal = true; return 'tick'; } S.round++; S.ans = {}; S.reveal = false; return 'tick'; }
      S.ans[p] = m.a; if (m.a === q[2]) S.score[p]++;
      if (Object.keys(S.ans).length >= S.n) S.reveal = true;
      return S.reveal ? (S.ans[p] === q[2] ? 'win' : 'tick') : 'tick';
    },
    render(root, S, v) {
      const [q, ans, right] = B.content.TRIVIA[S.order[S.round % S.order.length]], mine = S.ans[v.me];
      const card = el('div', 'gm-card triv');
      card.append(el('div', 'gm-qnum', T('Question {0}', S.round + 1)), el('h3', 'gm-q', T(q)));
      const grid = el('div', 'gm-answers');
      ans.forEach((a, i) => {
        const who = Object.entries(S.ans).filter(([, x]) => x === i).map(([p]) => v.name(+p));
        const b = btn('gm-ans a' + i + (S.reveal && i === right ? ' right' : '') + (S.reveal && i !== right && who.length ? ' wrong' : '') + (mine === i ? ' mine' : ''), '', () => v.act({ a: i }));
        b.append(el('span', 'gm-anstx', T(a))); if (S.reveal && who.length) b.append(el('small', '', who.join(', ')));
        b.disabled = mine != null || S.reveal || v.me < 0; grid.append(b);
      });
      card.append(grid);
      card.append(el('p', 'gm-sub', S.reveal ? (mine === right ? T('You got it!') : T('The answer is {0}.', T(ans[right]))) : mine != null ? T('Waiting for everyone… ({0} of {1})', Object.keys(S.ans).length, S.n) : T('Pick an answer.')));
      if (v.me === 0 || (S.reveal && v.me >= 0)) card.append(btn('gm-btn go', S.reveal ? T('Next question') : T('Show the answer'), () => v.act({ next: 1, r: S.round })));
      if (S.reveal) autoNext(S, v, 6000);
      root.append(card);
    },
    scoreOf: (S, p) => S.score[p],
  });
  const WYRG = party('Would You Rather', 'wyr', {
    init: (n, r) => ({ order: shuffled(B.content.WYR.length, r), round: 0, votes: {}, n }),
    addPlayer: S => { S.n++; },
    legal: (S, p, m) => m.next ? (m.r == null || m.r === S.round) && (p === 0 || (p >= 0 && Object.keys(S.votes).length >= S.n)) : (m.v === 0 || m.v === 1) && p >= 0 && S.votes[p] == null,
    apply(S, p, m) { if (m.next) { S.round++; S.votes = {}; return 'tick'; } S.votes[p] = m.v; return 'tick'; },
    render(root, S, v) {
      const pair = B.content.WYR[S.order[S.round % S.order.length]], mine = S.votes[v.me], n = Object.keys(S.votes).length;
      const card = el('div', 'gm-card wyr'); card.append(el('h3', 'gm-q', T('Would you rather…')));
      const row = el('div', 'gm-wyr');
      pair.forEach((txt, i) => {
        const who = Object.entries(S.votes).filter(([, x]) => x === i).map(([p]) => v.name(+p)), pct = n ? Math.round(who.length / n * 100) : 0;
        const b = btn('gm-wyrbtn o' + i + (mine === i ? ' mine' : ''), '', () => v.act({ v: i }));
        b.append(el('span', 'gm-wyrtx', T(txt)));
        if (mine != null) { const bar = el('span', 'gm-wyrbar'); bar.style.setProperty('--p', pct + '%'); b.append(bar, el('b', 'gm-wyrpct', pct + '%'), el('small', '', who.join(', '))); }
        b.disabled = mine != null || v.me < 0; row.append(b);
        if (i === 0) row.append(el('span', 'gm-or', T('or')));
      });
      const all = n >= S.n;
      card.append(row, el('p', 'gm-sub', all ? T('Everyone voted. Next question in a moment…') : mine != null ? T('Waiting for everyone… ({0} of {1})', n, S.n) : n === 1 ? T('1 vote') : T('{0} votes', n)));
      if (v.me === 0 || (all && v.me >= 0)) card.append(btn('gm-btn go', T('Next question'), () => v.act({ next: 1, r: S.round })));
      if (all) autoNext(S, v, 5000);
      root.append(card);
    },
  });
  const TODG = party('Truth or Dare', 'tod', {
    init: (n, r) => ({ seed: Math.floor(r() * 1e9), round: 0, who: -1, kind: null, n: -1, players: n, spun: 0 }),
    addPlayer: S => { S.players++; },
    legal: (S, p, m) => m.spin ? (p === 0 || p === S.who) && S.who >= -1 : m.k ? (m.k === 't' || m.k === 'd') && p === S.who && !S.kind : false,
    apply(S, p, m) {
      const r = rng(S.seed + S.spun * 101);
      if (m.spin) { S.spun++; S.who = Math.floor(r() * S.players); S.kind = null; S.n = -1; return 'tick'; }
      S.kind = m.k; S.n = Math.floor(r() * (m.k === 't' ? B.content.TRUTH.length : B.content.DARE.length)); return 'win';
    },
    render(root, S, v) {
      const card = el('div', 'gm-card tod');
      // a wheel with one colored slice per player; it spins and stops with the chosen player's slice under the pointer
      const n = Math.max(2, S.players), box2 = el('div', 'gm-wheelbox'), wheel = el('div', 'gm-wheel');
      let slices = '';
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * 2 * Math.PI - Math.PI / 2, a1 = ((i + 1) / n) * 2 * Math.PI - Math.PI / 2, big = 1 / n > 0.5 ? 1 : 0;
        const p = (a, r) => (50 + r * Math.cos(a)).toFixed(2) + ' ' + (50 + r * Math.sin(a)).toFixed(2), am = (a0 + a1) / 2;
        slices += '<path d="M50 50L' + p(a0, 46) + 'A46 46 0 ' + big + ' 1 ' + p(a1, 46) + 'Z" fill="' + PCOL[i % PCOL.length] + '" stroke="#fff" stroke-width="1.5"/>';
        const nm = String(v.name(i)).slice(0, 10).replace(/[<>&"]/g, '');
        slices += '<text x="' + (50 + 30 * Math.cos(am)).toFixed(1) + '" y="' + (50 + 30 * Math.sin(am)).toFixed(1) + '" font-size="7.5" font-weight="800" fill="#fff" text-anchor="middle" dominant-baseline="middle" transform="rotate(' + (am * 180 / Math.PI + 90).toFixed(1) + ' ' + (50 + 30 * Math.cos(am)).toFixed(1) + ' ' + (50 + 30 * Math.sin(am)).toFixed(1) + ')" font-family="system-ui,sans-serif">' + nm + '</text>';
      }
      wheel.append(svg('<circle cx="50" cy="50" r="49" fill="#fff"/>' + slices + '<circle cx="50" cy="50" r="9" fill="#fff" stroke="#e9ecef" stroke-width="2"/>'));
      const stop = S.who >= 0 ? -((S.who + 0.5) / n) : 0;
      const target = S.spun * 4 + stop, prev = v.local.wturns == null ? target : v.local.wturns, sv = wheel.firstChild;
      sv.style.setProperty('--turns', prev + 'turn'); v.local.wturns = target;
      if (prev !== target) requestAnimationFrame(() => requestAnimationFrame(() => sv.style.setProperty('--turns', target + 'turn')));
      box2.append(svg('<path d="M3 2h20L13 28Z" fill="#fff" stroke="#f76707" stroke-width="2.5" stroke-linejoin="round"/>', '0 0 26 30', 'gm-pointer'), wheel);
      card.append(box2);
      if (S.who < 0) card.append(el('h3', 'gm-q', T('Spin to pick who goes first')));
      else if (!S.kind) {
        card.append(el('h3', 'gm-q', S.who === v.me ? T('Your turn! Truth or dare?') : T("{0}'s turn: truth or dare?", v.name(S.who))));
        if (S.who === v.me) { const row = el('div', 'gm-tdrow'); row.append(btn('gm-td t', T('Truth'), () => v.act({ k: 't' })), btn('gm-td d', T('Dare'), () => v.act({ k: 'd' }))); card.append(row); }
      } else {
        const txt = S.kind === 't' ? B.content.TRUTH[S.n] : B.content.DARE[S.n];
        card.append(el('div', 'gm-tdtag ' + S.kind, S.kind === 't' ? T('Truth') : T('Dare')), el('h3', 'gm-q', T(txt)), el('p', 'gm-sub', S.who === v.me ? T('Your turn') : v.name(S.who)));
      }
      if (v.me === 0 || v.me === S.who) card.append(btn('gm-btn go', S.who < 0 ? T('Spin') : T('Spin again'), () => v.act({ spin: 1 })));
      root.append(card);
    },
  });

  const LIST = { ck: CK, ch: CH, c4: C4, wt: WT, ttt: TTT, triv: TRIV, wyr: WYRG, tod: TODG };
  const ORDER = ['ck', 'ch', 'c4', 'wt', 'ttt', 'triv', 'wyr', 'tod'];
  const BLURB = { ck: 'Jump and crown your way across the board', ch: 'The classic game of kings', c4: 'Drop discs and line up four', wt: 'Build words on the board for points', ttt: 'Three in a row wins', triv: 'Everyone answers, see who knows most', wyr: 'Vote and see how everyone chose', tod: 'Spin, then pick truth or dare' };
  const PLAYERS = { ck: '2', ch: '2', c4: '2', wt: '2–4', ttt: '2', triv: '2+', wyr: '2+', tod: '2+' };
  const ART = {
    ck: '<rect x="8" y="8" width="84" height="84" rx="10" fill="#7a4a24"/><g fill="#e8c99a"><rect x="16" y="16" width="17" height="17"/><rect x="50" y="16" width="17" height="17"/><rect x="33" y="33" width="17" height="17"/><rect x="67" y="33" width="17" height="17"/><rect x="16" y="50" width="17" height="17"/><rect x="50" y="50" width="17" height="17"/><rect x="33" y="67" width="17" height="17"/><rect x="67" y="67" width="17" height="17"/></g><circle cx="41.5" cy="24.5" r="7" fill="#e03131" stroke="#8a1c1c" stroke-width="2"/><circle cx="24.5" cy="41.5" r="7" fill="#222" stroke="#000" stroke-width="2"/><circle cx="58.5" cy="58.5" r="7" fill="#e03131" stroke="#8a1c1c" stroke-width="2"/><circle cx="75.5" cy="75.5" r="7" fill="#222" stroke="#000" stroke-width="2"/>',
    ch: '<rect x="8" y="8" width="84" height="84" rx="10" fill="#b58863"/><g fill="#f0d9b5"><rect x="8" y="8" width="21" height="21" rx="2"/><rect x="50" y="8" width="21" height="21"/><rect x="29" y="29" width="21" height="21"/><rect x="71" y="29" width="21" height="21"/><rect x="8" y="50" width="21" height="21"/><rect x="50" y="50" width="21" height="21"/><rect x="29" y="71" width="21" height="21"/><rect x="71" y="71" width="21" height="21"/></g><g transform="translate(26 18) scale(.5)" fill="#fff" stroke="#222" stroke-width="5">' + '<path d="M46 6h8v8h8v8h-8v8h-8v-8h-8v-8h8Z"/><path d="M50 32c-14 0-26 8-26 20 0 8 6 16 10 24h32c4-8 10-16 10-24 0-12-12-20-26-20Z"/><path d="M24 88c0-8 6-12 12-12h28c6 0 12 4 12 12Z"/></g>',
    c4: '<rect x="8" y="14" width="84" height="72" rx="10" fill="#1971c2"/><g fill="#0b2c4f"><circle cx="22" cy="30" r="7"/><circle cx="41" cy="30" r="7"/><circle cx="60" cy="30" r="7"/><circle cx="79" cy="30" r="7"/><circle cx="22" cy="50" r="7"/><circle cx="79" cy="50" r="7"/></g><circle cx="41" cy="50" r="7" fill="#fcc419"/><circle cx="60" cy="50" r="7" fill="#fa5252"/><circle cx="22" cy="70" r="7" fill="#fa5252"/><circle cx="41" cy="70" r="7" fill="#fcc419"/><circle cx="60" cy="70" r="7" fill="#fa5252"/><circle cx="79" cy="70" r="7" fill="#fcc419"/>',
    wt: '<rect x="8" y="8" width="84" height="84" rx="10" fill="#0f5132"/><g font-family="Georgia,serif" font-weight="700" font-size="18" text-anchor="middle"><rect x="14" y="38" width="22" height="24" rx="4" fill="#f8e7c4"/><text x="25" y="56" fill="#3b2a12">W</text><rect x="39" y="38" width="22" height="24" rx="4" fill="#f8e7c4"/><text x="50" y="56" fill="#3b2a12">O</text><rect x="64" y="38" width="22" height="24" rx="4" fill="#f8e7c4"/><text x="75" y="56" fill="#3b2a12">W</text><rect x="64" y="12" width="22" height="24" rx="4" fill="#f8e7c4"/><text x="75" y="30" fill="#3b2a12">A</text><rect x="64" y="64" width="22" height="24" rx="4" fill="#f8e7c4"/><text x="75" y="82" fill="#3b2a12">S</text></g>',
    ttt: '<rect x="8" y="8" width="84" height="84" rx="16" fill="#2b2f4a"/><path d="M38 18v64M62 18v64M18 38h64M18 62h64" stroke="#5c6380" stroke-width="4" stroke-linecap="round"/><path d="M20 20l12 12M32 20 20 32M68 68l12 12M80 68 68 80" stroke="#ff6b6b" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="7" fill="none" stroke="#4dabf7" stroke-width="5"/><circle cx="74" cy="26" r="7" fill="none" stroke="#4dabf7" stroke-width="5"/>',
    triv: '<rect x="8" y="8" width="84" height="84" rx="20" fill="#7048e8"/><circle cx="50" cy="44" r="24" fill="#fff" opacity=".18"/><text x="50" y="62" font-size="46" font-weight="800" text-anchor="middle" fill="#fff" font-family="system-ui,sans-serif">?</text><g fill="#ffd43b"><circle cx="24" cy="24" r="4"/><circle cx="78" cy="30" r="3"/><circle cx="74" cy="76" r="4"/></g>',
    wyr: '<rect x="8" y="8" width="84" height="84" rx="20" fill="#0ca678"/><rect x="16" y="24" width="30" height="52" rx="10" fill="#fff"/><rect x="54" y="24" width="30" height="52" rx="10" fill="#c3fae8"/><text x="31" y="58" font-size="22" font-weight="800" text-anchor="middle" fill="#0ca678" font-family="system-ui,sans-serif">A</text><text x="69" y="58" font-size="22" font-weight="800" text-anchor="middle" fill="#087f5b" font-family="system-ui,sans-serif">B</text>',
    tod: '<rect x="8" y="8" width="84" height="84" rx="20" fill="#f76707"/><circle cx="50" cy="52" r="30" fill="#ffd8a8"/><path d="M50 22v60M20 52h60M29 31l42 42M71 31 29 73" stroke="#f76707" stroke-width="3"/><circle cx="50" cy="52" r="7" fill="#fff"/><path d="M50 14l6 12H44Z" fill="#fff"/>',
  };

  // =====================================================================
  // Running a game
  // =====================================================================
  let cur = null;          // { id, g, host, pl:[ids], seed, moves:[], S, local:{} }
  let box = null, rootEl = null, minimized = false, picking = null;
  const E = () => cur && LIST[cur.g];
  const meIdx = () => cur ? cur.pl.indexOf(B.meId()) : -1;
  const nameOfIdx = i => { const id = cur && cur.pl[i]; return !id ? T('Someone') : id === B.meId() ? T('You') : B.nameOf(id); };
  const amHost = () => cur && cur.host === B.meId();

  // v102: a player can leave a 2-player game; it counts as a move so everyone sees the same thing
  const legalX = (e, S, p, m) => m && m.quit ? !S.over && e.kind !== 'party' : e.legal(S, p, m);
  const applyX = (e, S, p, m) => { if (m && m.quit) { if (!S.over) S.over = { left: p }; return null; } return e.apply(S, p, m); };
  function build(g, pl, seed) { const e = LIST[g], S = e.init(pl.length, rng(seed)); return S; }
  function replay(rec) {
    rec.S = build(rec.g, rec.pl.slice(0, rec.pl0 || rec.pl.length), rec.seed);
    const e = LIST[rec.g];
    for (const mv of rec.moves) { if (mv.join) { if (e.addPlayer) e.addPlayer(rec.S); continue; } applyX(e, rec.S, mv.p, mv.m); }
  }
  // the host starts a game
  function start(g, pl) {
    if (!B.canPlay()) return;
    const id = Math.random().toString(36).slice(2, 10), seed = Math.floor(Math.random() * 4294967295);
    picking = null; cur = { id, g, host: B.meId(), pl, pl0: pl.length, seed, moves: [], local: {} }; replay(cur);
    B.sendAll({ t: 'gm', a: 'open', id, g, host: cur.host, pl, seed });
    minimized = false; show(); tone('tick');
  }
  function stateMsg() { return { t: 'gm', a: 'state', id: cur.id, g: cur.g, host: cur.host, pl: cur.pl, pl0: cur.pl0, seed: cur.seed, moves: cur.moves }; }
  // someone asks to move: the host checks it and tells everyone
  function hostMove(fromId, m) {
    if (!cur || !amHost()) return;
    const e = E(), p = cur.pl.indexOf(fromId);
    if (p < 0 || !legalX(e, cur.S, p, m)) { if (fromId === B.meId()) tone('bad'); return; }
    const mv = { p, m }; cur.moves.push(mv); const r = applyX(e, cur.S, p, m);
    B.sendAll({ t: 'gm', a: 'mv', id: cur.id, n: cur.moves.length - 1, p, m });
    after(r);
  }
  function after(r) { if (r) tone(cur.S.over && cur.S.over.win != null && cur.S.over.win === meIdx() ? 'win' : r === 'win' && LIST[cur.g].kind !== 'party' ? 'drop' : r === 'win' ? 'win' : r); draw(); }
  function act(m) {
    if (!cur) return;
    if (amHost()) hostMove(B.meId(), m); else B.sendTo(cur.host, { t: 'gm', a: 'req', id: cur.id, m });
  }
  function got(fromId, m) {
    if (!m || typeof m !== 'object') return;
    if (m.a === 'open' || m.a === 'state') {
      if (m.host !== fromId || !LIST[m.g] || !Array.isArray(m.pl) || m.pl.length > 8) return;
      // v119: we're hosting a game still being played: keep it (unless both of us just started one at once: the lower id wins)
      if (cur && cur.id !== m.id && amHost() && !cur.S.over && (cur.moves.length || String(m.id) > cur.id)) return;
      const rec = { id: String(m.id).slice(0, 20), g: m.g, host: fromId, pl: m.pl.map(String), pl0: +m.pl0 || m.pl.length, seed: m.seed >>> 0, moves: Array.isArray(m.moves) ? m.moves.slice(0, 5000) : [], local: {} };
      try { replay(rec); } catch (_) { return; }
      const fresh = !cur || cur.id !== rec.id; cur = rec;
      if (fresh && m.a === 'open') { minimized = false; B.notify(T('{0} started {1}', B.nameOf(fromId), T(LIST[m.g].name))); tone('tick'); }
      show(); return;
    }
    if (!cur || m.id !== cur.id) return;
    if (m.a === 'req') { hostMove(fromId, m.m); return; }
    if (m.a === 'sync') { gotSync(fromId, m); return; }
    if (fromId !== cur.host) return;
    if (m.a === 'mv') {
      if (m.n !== cur.moves.length) { if (m.n > cur.moves.length) B.sendTo(cur.host, { t: 'gm', a: 'sync', id: cur.id }); return; }
      const e = E(); cur.moves.push({ p: m.p, m: m.m });
      if (m.m && m.m.join) { cur.pl.push(String(m.m.join)); if (e.addPlayer) e.addPlayer(cur.S); draw(); return; }
      let r; try { r = applyX(e, cur.S, m.p, m.m); } catch (_) { return; }
      after(r);
    } else if (m.a === 'close') { cur = null; hide(); B.notify(T('The game ended.')); }
  }
  function gotSync(fromId, m) { if (cur && amHost() && m.id === cur.id) B.sendTo(fromId, stateMsg()); }
  // people joining the call: the host shares the game; party games add them as players
  function joined(id) {
    if (!cur || !amHost()) return;
    if (E().kind === 'party' && !cur.pl.includes(id) && cur.pl.length < 8) { cur.moves.push({ p: -1, m: { join: id } }); cur.pl.push(id); if (E().addPlayer) E().addPlayer(cur.S); B.sendAll({ t: 'gm', a: 'mv', id: cur.id, n: cur.moves.length - 1, p: -1, m: { join: id } }); }
    B.sendTo(id, stateMsg()); draw();
  }
  function left(id) {
    if (!cur) return;
    if (cur.host === id) { cur = null; hide(); B.notify(T('The game ended because the host left.')); }
    else if (cur.pl.includes(id) && E().kind !== 'party' && !cur.S.over) { cur.S.over = { left: cur.pl.indexOf(id) }; draw(); }
  }
  function end() { if (cur && amHost()) B.sendAll({ t: 'gm', a: 'close', id: cur.id }); cur = null; hide(); }
  function reset() { cur = null; picking = null; hide(); }

  // ---------- on screen ----------
  function ensureBox() {
    if (box) return;
    box = document.getElementById('gamebox'); rootEl = document.getElementById('gmroot');
    document.getElementById('gmmin').addEventListener('click', () => { minimized = true; hide(true); });
    document.getElementById('gmclose').addEventListener('click', closeAsk);
    addEventListener('resize', () => { if (box && !box.hidden) fit(); });
  }
  function show() { ensureBox(); box.hidden = false; B.layout(true); draw(); }
  function hide(keepPill) { if (!box) ensureBox(); box.hidden = true; B.layout(false, !!(keepPill && cur)); }
  function reopen() { minimized = false; show(); }
  // v102: one clear way out. The host ends the game for everyone; anyone else leaves it.
  function closeAsk() {
    if (!cur || (picking && !cur)) { picking = null; hide(); return; }
    const e = E(), me = meIdx(), playing = !cur.S.over && me >= 0 && e.kind !== 'party';
    if (amHost()) {
      if (cur.S.over || cur.pl.length < 2) { end(); return; }
      confirmOv(T('End the game for everyone?'), T('The game closes on every screen.'), T('End game'), end);
    } else if (playing) {
      confirmOv(T('Leave this game?'), T('{0} will see that you left.', B.nameOf(cur.host)), T('Leave game'), () => { act({ quit: 1 }); leaveLocal(); });
    } else leaveLocal();
  }
  function leaveLocal() { minimized = true; picking = null; hide(false); B.notify(T('You left the game. Open Game mode to go back to it.')); }
  function confirmOv(title, text, yes, fn) {
    const ov = el('div', 'gm-over'), card = el('div', 'gm-pop gm-ask');
    card.append(el('h3', '', title), el('p', 'gm-sub', text));
    const row = el('div', 'gm-askrow');
    row.append(btn('gm-btn', T('Keep playing'), () => ov.remove()), btn('gm-btn danger', yes, () => { ov.remove(); fn(); }));
    card.append(row); ov.append(card); rootEl.append(ov);
  }
  function headLabels() {
    const c = document.getElementById('gmclose'), l = c && c.querySelector('span'); if (!l) return;
    const t = !cur ? T('Close') : amHost() ? (cur.S.over ? T('Close') : T('End game')) : T('Leave');
    l.textContent = t; c.setAttribute('aria-label', t); c.title = t;
  }
  function fit() {
    const stage = rootEl.querySelector('.gm-stage'); if (!stage) return;
    const r = stage.getBoundingClientRect(), g = cur && !picking ? cur.g : '';
    const w = r.width - 8, h = r.height - 8, room = g === 'wt' ? 150 : g === 'ch' ? 36 : 0;
    const bs = g === 'c4' ? Math.min(w, (h) * 7 / 6) : Math.min(w, h - room);
    stage.style.setProperty('--bs', Math.max(180, Math.floor(bs)) + 'px');
  }
  function openPicker() {
    if (!B.canPlay()) return;
    // v119: Game mode always opens the list of games (a game still being played stays one tap away with Back to the game),
    // so a finished checkers game doesn't sit on the screen when you want to play something else
    if (cur && !amHost() && !cur.S.over) { reopen(); return; }
    ensureBox(); picking = { step: 'list', force: true }; minimized = false;
    box.hidden = false; B.layout(true); draw();
  }
  function promote(cb) {
    const ov = el('div', 'gm-over'), card = el('div', 'gm-pop'); card.append(el('h3', '', T('Promote to')));
    const row = el('div', 'gm-prow'), white = meIdx() === 0;
    for (const x of 'qrbn') { const b = btn('gm-pbtn', '', () => { ov.remove(); cb(x); }, x); b.append(chPiece(white ? x.toUpperCase() : x)); row.append(b); }
    card.append(row); ov.append(card); rootEl.append(ov);
  }
  function askLetter(cb) {
    const ov = el('div', 'gm-over'), card = el('div', 'gm-pop'); card.append(el('h3', '', T('Choose a letter')));
    const grid = el('div', 'gm-letters');
    for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') grid.append(btn('gm-lbtn', l, () => { ov.remove(); cb(l); }));
    card.append(grid, btn('gm-btn', T('Cancel'), () => ov.remove())); ov.append(card); rootEl.append(ov);
  }
  function draw() {
    ensureBox(); if (box.hidden) return; headLabels();
    rootEl.textContent = '';
    const title = document.getElementById('gmtitle');
    if (picking && (!cur || picking.force)) { title.textContent = T('Game mode'); drawPicker(); return; }
    if (!cur) { title.textContent = T('Game mode'); picking = { step: 'list' }; drawPicker(); return; }
    const e = E(), S = cur.S, me = meIdx(); title.textContent = T(e.name);
    // the players
    const chips = el('div', 'gm-players'), turn = e.turnOf(S);
    cur.pl.forEach((id, i) => {
      const c = el('div', 'gm-chip' + (turn === i ? ' turn' : '') + (S.over && S.over.win === i ? ' won' : ''));
      const dot = el('span', 'gm-dot'); dot.style.background = cur.g === 'ch' ? (i === 0 ? '#f8f4ea' : '#222') : cur.g === 'ck' ? (i === 0 ? '#e03131' : '#222') : cur.g === 'c4' ? (i === 0 ? '#fa5252' : '#fcc419') : cur.g === 'ttt' ? (i === 0 ? '#ff6b6b' : '#4dabf7') : PCOL[i % PCOL.length];
      c.append(dot, el('span', 'gm-name', nameOfIdx(i)));
      const sc = cur.g === 'wt' ? S.score[i] : e.scoreOf ? e.scoreOf(S, i) : null; if (sc != null) c.append(el('b', 'gm-score', String(sc)));
      chips.append(c);
    });
    rootEl.append(chips);
    // what's happening
    let status = '';
    if (S.over) status = S.over.left != null ? T('{0} left the game.', nameOfIdx(S.over.left)) : S.over.tie != null ? (S.over.stale ? T('Stalemate. It\'s a draw!') : T("It's a draw!")) : S.over.win === me ? (S.over.resign ? T('They resigned. You win!') : T('You win!')) : T('{0} wins!', nameOfIdx(S.over.win)) + (S.over.mate ? ' ' + T('Checkmate.') : '');
    else if (turn != null) status = turn === me ? (cur.g === 'ck' && S.chain >= 0 ? (S.free ? T('You can jump again, or end your turn.') : T('Keep jumping!')) : cur.g === 'ch' && S.check >= 0 ? T('Your turn. You are in check!') : T('Your turn')) : T("{0}'s turn", nameOfIdx(turn)) + (me < 0 ? ' · ' + T('You are watching') : '');
    if (status) rootEl.append(el('p', 'gm-status' + (S.over ? ' over' : turn === me ? ' mine' : ''), status));
    const stage = el('div', 'gm-stage g-' + cur.g); rootEl.append(stage);
    const view = { me, local: cur.local, act, redraw: draw, name: nameOfIdx, promote, askLetter };
    try { e.render(stage, S, view); } catch (err) { stage.append(el('p', 'gm-sub', T('Something went wrong with this game.'))); }
    // buttons along the bottom
    const foot = el('div', 'gm-foot');
    if (cur.g === 'ch' && !S.over && me >= 0) foot.append(btn('gm-btn ghost', T('Resign'), () => { if (confirmResign()) act({ resign: 1 }); }));
    if (cur.g === 'ck' && !S.over && me >= 0) {
      if (S.chain >= 0 && S.free && turn === me) foot.append(btn('gm-btn go', T('End turn'), () => act({ stop: 1 })));
      if (!S.started) {
        const r = btn('gm-btn ghost gm-rule' + (S.free ? '' : ' on'), '', () => act({ rule: 1, force: S.free ? 1 : 0 }));
        r.setAttribute('role', 'switch'); r.setAttribute('aria-checked', S.free ? 'false' : 'true');
        r.append(el('i', 'gm-sw'), el('span', '', T('Must jump')));
        foot.append(r);
      } else foot.append(el('span', 'gm-sub', S.free ? T('Jumps are optional') : T('Must jump when you can')));
    }
    if (amHost()) { foot.append(btn('gm-btn', T('New game'), () => start(cur.g, freshPlayers()))); foot.append(btn('gm-btn', T('Pick another game'), () => { picking = { step: 'list', force: true }; draw(); })); }
    else if (S.over || me < 0) { foot.append(btn('gm-btn', T('New game'), () => start(cur.g, freshPlayers()))); foot.append(btn('gm-btn', T('Pick another game'), () => { picking = { step: 'list', force: true }; draw(); })); }
    else foot.append(el('span', 'gm-sub', T('{0} is hosting', B.nameOf(cur.host))));
    rootEl.append(foot);
    requestAnimationFrame(fit);
  }
  let resignAsk = 0;
  function confirmResign() { const now = Date.now(); if (now - resignAsk < 4000) return true; resignAsk = now; B.notify(T('Tap Resign again to give up this game.')); return false; }
  function freshPlayers() {
    const e = E(), people = B.people().map(p => p.id);
    if (e.kind === 'party') return [B.meId(), ...people].slice(0, 8);
    if (e.kind === 'word') return [B.meId(), ...people.filter(id => cur.pl.includes(id)), ...people.filter(id => !cur.pl.includes(id))].slice(0, Math.max(2, Math.min(4, cur.pl.length)));
    const other = cur.pl.find(id => id !== B.meId() && people.includes(id)) || people[0]; return [B.meId(), other].filter(Boolean);
  }
  function drawPicker() {
    const people = B.people();
    if (picking.step === 'who') {
      const g = picking.g, e = LIST[g], card = el('div', 'gm-who');
      card.append(el('h3', '', e.kind === 'word' ? T('Who is playing? Pick up to 3 people.') : T('Who do you want to play against?')));
      const chosen = picking.chosen || (picking.chosen = new Set());
      for (const p of people) {
        const b = btn('gm-person' + (chosen.has(p.id) ? ' on' : ''), '', () => {
          if (e.kind === 'word') { chosen.has(p.id) ? chosen.delete(p.id) : chosen.size < 3 && chosen.add(p.id); draw(); }
          else start(g, [B.meId(), p.id]);
        });
        b.append(el('span', 'gm-av', (p.name || '?').trim().slice(0, 1).toUpperCase()), el('span', '', p.name)); card.append(b);
      }
      if (e.kind === 'word') { const go = btn('gm-btn go', T('Start'), () => start(g, [B.meId(), ...chosen])); go.disabled = !chosen.size; card.append(go); }
      card.append(btn('gm-btn ghost', T('Back'), () => { picking = { step: 'list', force: picking.force }; draw(); }));
      rootEl.append(card); return;
    }
    rootEl.append(el('p', 'gm-intro', T('Play together on a big board while you talk. Everyone in the call sees the same game.')));
    const grid = el('div', 'gm-pick');
    for (const g of ORDER) {
      const e = LIST[g], b = btn('gm-gcard g-' + g, '', () => {
        if (!people.length) { B.notify(T('Connect to another device first.')); return; }
        if (e.kind === 'party') { start(g, [B.meId(), ...people.map(p => p.id)].slice(0, 8)); return; }
        if (e.kind === 'word' && people.length === 1) { start(g, [B.meId(), people[0].id]); return; }
        if (e.kind === 'duel' && people.length === 1) { start(g, [B.meId(), people[0].id]); return; }
        picking = { step: 'who', g, force: picking.force }; draw();
      });
      b.append(svg(ART[e.icon], '0 0 100 100', 'gm-art'), el('b', '', T(e.name)), el('small', '', T(BLURB[g])), el('span', 'gm-pl', T('{0} players', PLAYERS[g])));
      grid.append(b);
    }
    rootEl.append(grid);
    if (cur && picking.force) rootEl.append(btn('gm-btn ghost', T('Back to the game'), () => { picking = null; draw(); }));
  }

  window.TelegrfGames = {
    init(bridge) { B = bridge; },
    open: openPicker, reopen, got, gotSync, joined, left, reset,
    close: () => { if (!cur) { hide(); return; } ensureBox(); if (box.hidden) { box.hidden = false; B.layout(true); draw(); } closeAsk(); },
    minimize: () => { if (box && !box.hidden) { minimized = true; hide(true); } },
    active: () => !!cur, visible: () => !!(box && !box.hidden), title: () => cur ? T(LIST[cur.g].name) : '',
    _debug: () => cur && { g: cur.g, me: meIdx(), pl: cur.pl, host: cur.host, n: cur.moves.length, S: cur.S },
    _rules: { CK, CH, C4, WT, TTT, chLegal },
  };
})();
