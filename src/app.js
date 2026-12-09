/* ===== Application : interface, parties, IA, en ligne, analyse ===== */
'use strict';

/* ---------------- Sons (WebAudio, aucun fichier) ---------------- */
let audioCtx = null;
function ac() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } }
  return audioCtx;
}
function tone(freq, dur, type, gain, delay) {
  const c = ac(); if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(gain || .15, c.currentTime + (delay || 0));
  g.gain.exponentialRampToValueAtTime(.001, c.currentTime + (delay || 0) + dur);
  o.connect(g); g.connect(c.destination);
  o.start(c.currentTime + (delay || 0)); o.stop(c.currentTime + (delay || 0) + dur);
}
const SFX = {
  move() { tone(520, .07, 'sine', .18); tone(260, .09, 'triangle', .12, .01); },
  capture() { tone(180, .12, 'triangle', .28); tone(90, .14, 'sine', .2, .01); },
  check() { tone(760, .09, 'sine', .16); tone(950, .1, 'sine', .16, .1); },
  end() { tone(440, .16, 'sine', .16); tone(554, .16, 'sine', .16, .14); tone(659, .3, 'sine', .16, .28); },
  great() { tone(880, .1, 'sine', .12); tone(1320, .18, 'sine', .1, .09); },
  bad() { tone(220, .16, 'sawtooth', .07); tone(180, .2, 'sawtooth', .07, .12); }
};
function playSfx(name) { try { SFX[name] && SFX[name](); } catch (e) { } }

/* ---------------- Utilitaires ---------------- */
const $ = id => document.getElementById(id);
function toast(msg, ms) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(t._to); t._to = setTimeout(() => t.classList.remove('show'), ms || 2600);
}
function showModal(html) {
  const r = $('modal-root');
  r.innerHTML = '<div class="modal">' + html + '</div>';
  r.classList.add('show');
  return r;
}
function closeModal() { const r = $('modal-root'); r.classList.remove('show'); r.innerHTML = ''; }

function fmtClock(ms) {
  if (ms < 0) ms = 0;
  const s = Math.ceil(ms / 1000);
  if (ms < 20000) {
    const t = (ms / 1000).toFixed(1);
    const m = Math.floor(ms / 60000);
    return m + ':' + (ms / 1000 - m * 60).toFixed(1).padStart(4, '0');
  }
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}

/* ---------------- Échiquier générique ---------------- */
class Board {
  constructor(opts) {
    this.boardEl = opts.boardEl;
    this.piecesEl = opts.piecesEl;
    this.clickEl = opts.clickEl;
    this.interactive = !!opts.interactive;
    this.orientation = 'w';
    this.pieceEls = new Map();
    this.onMove = null;
    this.build();
  }
  dispXY(sq) {
    if (this.orientation === 'w') return [sq & 7, 7 - (sq >> 3)];
    return [7 - (sq & 7), sq >> 3];
  }
  sqAtDisp(gx, gy) {
    if (this.orientation === 'w') return (7 - gy) * 8 + gx;
    return gy * 8 + (7 - gx);
  }
  build() {
    let html = '';
    for (let gy = 0; gy < 8; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        const sq = this.sqAtDisp(gx, gy);
        const light = ((sq >> 3) + (sq & 7)) % 2 === 1;
        html += `<div class="sq ${light ? 'light' : 'dark'}" data-sq="${sq}" style="grid-area:${gy + 1}/${gx + 1}"><div class="hl"></div></div>`;
      }
    }
    this.boardEl.innerHTML = html;
    this.squares = {};
    this.boardEl.querySelectorAll('.sq').forEach(el => this.squares[el.dataset.sq] = el);
    let cl = '';
    for (let gy = 0; gy < 8; gy++) {
      for (let gx = 0; gx < 8; gx++) {
        const sq = this.sqAtDisp(gx, gy);
        cl += `<div class="csq" data-sq="${sq}" style="left:${gx * 12.5}%;top:${gy * 12.5}%"></div>`;
      }
    }
    this.clickEl.innerHTML = cl;
    if (this.interactive) this.bindEvents();
  }
  setOrientation(o) {
    if (this.orientation === o) return;
    this.orientation = o;
    this.build();
    this.pieceEls.clear();
    this._syncAll = true;
  }
  pieceId(p) { return 'p-' + (p === p.toUpperCase() ? p.toLowerCase() + 'w' : p + 'b'); }
  sync(game, animate = true) {
    const desired = new Map();
    for (let sq = 0; sq < 64; sq++) {
      const p = game.board[sq];
      if (p) desired.set(sq, this.pieceId(p));
    }
    const occupied = new Set(desired.keys());
    const usedEls = new Set();
    const next = new Map();
    for (const [sq, id] of desired) {
      const el = this.pieceEls.get(sq);
      if (el && el.dataset.pid === id) { usedEls.add(el); next.set(sq, el); el.classList.remove('grab'); }
    }
    for (const [sq, id] of desired) {
      if (next.has(sq)) continue;
      let donor = null;
      for (const [osq, oel] of this.pieceEls) {
        if (usedEls.has(oel) || occupied.has(osq)) continue;
        if (oel.dataset.pid === id) { donor = oel; break; }
      }
      const [x, y] = this.dispXY(sq);
      if (donor) {
        usedEls.add(donor);
        next.set(sq, donor);
        donor.classList.remove('grab');
        donor.classList.remove('gone');
        if (!animate) donor.style.transition = 'none';
        donor.style.transform = `translate(${x * 100}%,${y * 100}%)`;
        if (!animate) requestAnimationFrame(() => donor.style.transition = '');
      } else {
        const el = document.createElement('div');
        el.className = 'piece';
        el.dataset.pid = id;
        el.innerHTML = `<svg viewBox="0 0 45 45"><use href="#${id}"/></svg>`;
        if (!animate) el.style.transition = 'none';
        el.style.transform = `translate(${x * 100}%,${y * 100}%)`;
        if (!animate) requestAnimationFrame(() => el.style.transition = '');
        this.piecesEl.appendChild(el);
        usedEls.add(el);
        next.set(sq, el);
      }
    }
    for (const el of this.piecesEl.querySelectorAll('.piece')) {
      if (!usedEls.has(el)) {
        el.classList.remove('grab');
        el.classList.add('gone');
        setTimeout(() => el.remove(), 260);
      }
    }
    this.pieceEls = next;
  }
  clearMarks() {
    for (const el of Object.values(this.squares)) {
      el.classList.remove('last', 'sel', 'hint', 'hintcap', 'check');
    }
  }
  markLast(m) {
    if (!this.squares[m.from] || !this.squares[m.to]) return;
    this.squares[m.from].classList.add('last');
    this.squares[m.to].classList.add('last');
  }
  markCheck(game) {
    const color = game.turn;
    if (game.inCheck(color)) {
      const k = game.kingSq(color);
      if (k >= 0) this.squares[k].classList.add('check');
    }
  }
  showHints(from, moves) {
    this.squares[from].classList.add('sel');
    for (const m of moves) {
      const el = this.squares[m.to];
      el.classList.add(m.flags & 1 ? 'hintcap' : 'hint');
    }
  }
  drawArrow(from, to, color) {
    const svg = this.arrowEl;
    if (!svg) return;
    svg.classList.remove('hidden');
    svg.innerHTML = '';
    const [x1, y1] = this.dispXY(from), [x2, y2] = this.dispXY(to);
    const cx1 = x1 * 12.5 + 6.25, cy1 = y1 * 12.5 + 6.25;
    const cx2 = x2 * 12.5 + 6.25, cy2 = y2 * 12.5 + 6.25;
    const dx = cx2 - cx1, dy = cy2 - cy1, len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const bx = cx2 - ux * 4.2, by = cy2 - uy * 4.2;
    svg.innerHTML = `
      <defs><marker id="ah" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto">
        <path d="M0,0 L4,2 L0,4 z" fill="${color}"/></marker></defs>
      <line x1="${cx1}" y1="${cy1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="2.6"
        stroke-linecap="round" opacity=".75" marker-end="url(#ah)"/>`;
  }
  clearArrow() { if (this.arrowEl) { this.arrowEl.classList.add('hidden'); this.arrowEl.innerHTML = ''; } }

  bindEvents() {
    this.clickEl.addEventListener('pointerdown', e => {
      const target = e.target.closest('.csq');
      if (!target) return;
      try { this.clickEl.setPointerCapture(e.pointerId); } catch (err) { }
      const sq = +target.dataset.sq;
      this._downSq = sq;
      this._downXY = [e.clientX, e.clientY];
      this._moved = false;
      if (this.onSquareDown) this.onSquareDown(sq, e);
    });
    this.clickEl.addEventListener('pointermove', e => {
      if (this._downSq == null || !this._dragEl) return;
      const dx = e.clientX - this._downXY[0], dy = e.clientY - this._downXY[1];
      if (!this._moved && Math.hypot(dx, dy) < 5) return;
      this._moved = true;
      const r = this.boardEl.getBoundingClientRect();
      const size = r.width / 8;
      const px = e.clientX - r.left - size / 2, py = e.clientY - r.top - size / 2;
      this._dragEl.style.transform = `translate(${px}px,${py}px)`;
    });
    const up = e => {
      if (this._downSq == null) return;
      const sq = this._downSq;
      const dragEl = this._dragEl;
      const moved = this._moved;
      this._downSq = null; this._dragEl = null;
      let dest = sq;
      if (moved) {
        const r = this.boardEl.getBoundingClientRect();
        const gx = Math.floor((e.clientX - r.left) / (r.width / 8));
        const gy = Math.floor((e.clientY - r.top) / (r.height / 8));
        if (gx >= 0 && gx < 8 && gy >= 0 && gy < 8) dest = this.sqAtDisp(gx, gy);
        if (dragEl) requestAnimationFrame(() => this.reposition(dragEl));
      }
      if (this.onSquareUp) this.onSquareUp(sq, dest, moved, e);
    };
    this.clickEl.addEventListener('pointerup', up);
    this.clickEl.addEventListener('pointercancel', () => { this._downSq = null; this._dragEl = null; });
  }
  reposition(el) {
    for (const [sq, e] of this.pieceEls) {
      if (e === el) {
        const [x, y] = this.dispXY(sq);
        el.style.transform = `translate(${x * 100}%,${y * 100}%)`;
        return;
      }
    }
  }
}

/* ---------------- État global de la partie ---------------- */
const G = {
  chess: null,
  mode: null,          // 'local' | 'ai' | 'online'
  myColor: 'w',
  aiLevel: 1,
  tc: null,            // {base(ms), inc(ms)} ou null
  clock: { w: 0, b: 0 },
  clockActive: false,
  lastTick: 0,
  timer: null,
  log: [],
  over: false,
  result: null,
  names: { w: 'Blancs', b: 'Noirs' },
  autoFlip: true,
  board: null,
  selected: null,
  thinking: false,
  rematchOffered: false
};

const AI_COLORS = { 0: '#dcdcdb', 1: '#565352' };

/* ---------------- Écrans ---------------- */
function showScreen(name) {
  $('screen-home').classList.toggle('hidden', name !== 'home');
  $('screen-game').classList.toggle('hidden', name !== 'game');
  $('screen-analysis').classList.toggle('hidden', name !== 'analysis');
}

/* ---------------- Démarrage d'une partie ---------------- */
function startGame(cfg) {
  stopClock();
  Object.assign(G, {
    chess: new Chess(),
    mode: cfg.mode,
    myColor: cfg.myColor || 'w',
    aiLevel: cfg.aiLevel != null ? cfg.aiLevel : 1,
    tc: cfg.tc ? { base: cfg.tc.base * 1000, inc: (cfg.tc.inc || 0) * 1000 } : null,
    log: [], over: false, result: null, selected: null, thinking: false,
    autoFlip: cfg.autoFlip !== false, rematchOffered: false
  });
  if (G.tc) { G.clock = { w: G.tc.base, b: G.tc.base }; G.clockActive = true; }

  if (cfg.orientation) G.board.orientation = cfg.orientation;
  else {
    const o = (cfg.mode === 'ai') ? G.myColor : (cfg.mode === 'online' ? G.myColor : 'w');
    G.board.orientation = o;
  }
  G.board._syncAll = true;

  setNames(cfg.names);
  $('wait-overlay').classList.add('hidden');
  $('movelist').innerHTML = '<div class="mempty">Les blancs commencent.<br>Bonne chance !</div>';
  renderPlayers();
  updateClocksUI();
  showScreen('game');

  G.board.sync(G.chess, false);
  G.board.clearMarks();
  G.board.clearArrow();

  if (G.tc) startClock();
  if (G.mode === 'ai' && G.chess.turn !== G.myColor) scheduleAi();
}

function setNames(names) {
  G.names = names || { w: 'Blancs', b: 'Noirs' };
  renderPlayers();
}

function renderPlayers() {
  const topColor = G.board.orientation === 'w' ? 'b' : 'w';
  const botColor = topColor === 'w' ? 'b' : 'w';
  const fill = (row, color, prefix) => {
    const name = G.names[color] || (color === 'w' ? 'Blancs' : 'Noirs');
    $(prefix + '-name').textContent = name;
    const av = $(prefix + '-av');
    av.textContent = name.charAt(0).toUpperCase();
    av.className = 'avatar ' + (color === 'w' ? 'av-w' : 'av-b');
  };
  fill(null, topColor, 'top');
  fill(null, botColor, 'bottom');
  updateCaptured();
}

/* ---------------- Pièces capturées / matériel ---------------- */
function capturedOf(color) {
  const init = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const cnt = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const p of G.chess.board) {
    if (!p) continue;
    const isW = p === p.toUpperCase();
    if ((color === 'w') === isW) {
      const t = p.toLowerCase();
      if (t !== 'k' && cnt[t] != null) cnt[t]++;
    }
  }
  const missing = [];
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    for (let i = 0; i < init[t] - cnt[t]; i++) missing.push(t);
  }
  return missing;
}
function materialDiff() {
  let d = 0;
  for (const p of G.chess.board) {
    if (!p) continue;
    const v = { p: 1, n: 3, b: 3, r: 5, q: 9 }[p.toLowerCase()] || 0;
    d += p === p.toUpperCase() ? v : -v;
  }
  return d;
}
function updateCaptured() {
  const topColor = G.board.orientation === 'w' ? 'b' : 'w';
  const botColor = topColor === 'w' ? 'b' : 'w';
  const render = (el, captorColor) => {
    const opp = captorColor === 'w' ? 'b' : 'w';
    const caps = capturedOf(opp);
    el.innerHTML = caps.map(t => `<svg viewBox="0 0 45 45"><use href="#p-${t}${opp}"/></svg>`).join('');
    const d = materialDiff();
    const adv = captorColor === 'w' ? d : -d;
    if (adv > 0) el.innerHTML += `<span class="capdiff">+${adv}</span>`;
  };
  render($('top-captured'), topColor);
  render($('bottom-captured'), botColor);
}

/* ---------------- Horloges ---------------- */
function startClock() {
  stopClock();
  if (!G.tc || G.over) return;
  G.lastTick = Date.now();
  G.timer = setInterval(tick, 100);
}
function stopClock() { if (G.timer) { clearInterval(G.timer); G.timer = null; } }
function tick() {
  if (!G.clockActive || G.over || !G.tc) return;
  const now = Date.now();
  const dt = now - G.lastTick;
  G.lastTick = now;
  const side = G.chess.turn;
  G.clock[side] -= dt;
  if (G.clock[side] <= 0) {
    G.clock[side] = 0;
    updateClocksUI();
    const winner = side === 'w' ? '0-1' : '1-0';
    endGame(winner, 'timeout');
    return;
  }
  updateClocksUI();
}
function updateClocksUI() {
  const topColor = G.board.orientation === 'w' ? 'b' : 'w';
  const botColor = topColor === 'w' ? 'b' : 'w';
  const paint = (el, color) => {
    if (!G.tc) { el.textContent = '—'; el.classList.remove('active', 'low'); return; }
    el.textContent = fmtClock(G.clock[color]);
    const active = !G.over && G.clockActive && G.chess.turn === color;
    el.classList.toggle('active', active);
    el.classList.toggle('low', G.clock[color] < 20000);
  };
  paint($('top-clock'), topColor);
  paint($('bottom-clock'), botColor);
}

/* ---------------- Liste des coups ---------------- */
function iconHtml(entry) {
  if (!entry.cls) return '';
  const c = entry.cls;
  if (c.icon === 'book') {
    return `<span class="micon icon-book" style="background:${c.color}" title="${c.label}">
      <svg viewBox="0 0 24 24" fill="#fff"><path d="M21 5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.5.3-5 1.5-1.5-1.2-3.3-1.5-5-1.5S4.1 4.9 3 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C4.8 20.55 6.3 20.3 7.5 20.3c1.7 0 3.5.3 5 1.5 1.4-.85 3.8-1.5 5.5-1.5 1.35 0 2.75.25 3.9.85.05.05.15.05.2.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.9.65-5.5 1.5V8c1.6-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z"/></svg></span>`;
  }
  if (c.icon === '✓') {
    return `<span class="micon icon-best" style="background:${c.color}" title="${c.label}">
      <svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg></span>`;
  }
  if (c.icon === '→') return `<span class="micon" style="background:${c.color}" title="${c.label}">→</span>`;
  return `<span class="micon" style="background:${c.color}" title="${c.label}">${c.icon}</span>`;
}

function renderMoveList() {
  const el = $('movelist');
  if (!G.log.length) {
    el.innerHTML = '<div class="mempty">Les blancs commencent.<br>Bonne chance !</div>';
    return;
  }
  let html = '';
  for (let i = 0; i < G.log.length; i += 2) {
    const w = G.log[i], b = G.log[i + 1];
    html += `<div class="mrow"><div class="mnum">${i / 2 + 1}</div>`;
    html += `<div class="mcell">${iconHtml(w)}<span>${w.san}</span></div>`;
    html += b ? `<div class="mcell">${iconHtml(b)}<span>${b.san}</span></div>` : '<div class="mcell"></div>';
    html += '</div>';
  }
  el.innerHTML = html;
  el.scrollTop = el.scrollHeight;
}
function flashBadge(entry, badgeId) {
  const badge = $(badgeId || 'move-badge');
  const icon = badge.querySelector('.micon');
  icon.style.background = entry.cls.color;
  icon.innerHTML = entry.cls.icon === 'book'
    ? '<svg viewBox="0 0 24 24" fill="#fff"><path d="M21 5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.5.3-5 1.5-1.5-1.2-3.3-1.5-5-1.5S4.1 4.9 3 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C4.8 20.55 6.3 20.3 7.5 20.3c1.7 0 3.5.3 5 1.5 1.4-.85 3.8-1.5 5.5-1.5 1.35 0 2.75.25 3.9.85.05.05.15.05.2.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.9.65-5.5 1.5V8c1.6-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z"/></svg>'
    : entry.cls.icon === '✓'
      ? '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>'
      : entry.cls.icon;
  $('badge-label').textContent = entry.cls.label;
  badge.classList.add('show');
  clearTimeout(badge._to);
  badge._to = setTimeout(() => badge.classList.remove('show'), 2000);
}

/* ---------------- Classification asynchrone ---------------- */
function classifyAsync(gameBeforeSnapshot, move, logIndex) {
  setTimeout(() => {
    try {
      const cls = classifyMove(gameBeforeSnapshot, move, 2, Date.now() + 600);
      const entry = G.log[logIndex];
      if (entry) {
        entry.cls = cls;
        renderMoveList();
        flashBadge(entry);
        if (cls.type === 'brilliant' || cls.type === 'great') playSfx('great');
        if (cls.type === 'blunder' || cls.type === 'mistake') playSfx('bad');
      }
    } catch (e) { /* l'analyse ne doit jamais casser la partie */ }
  }, 60);
}

/* ---------------- Jouer un coup ---------------- */
function isMyTurn() {
  if (G.over || !G.chess) return false;
  if (G.mode === 'local') return true;
  if (G.mode === 'ai') return G.chess.turn === G.myColor && !G.thinking;
  if (G.mode === 'online') return G.chess.turn === G.myColor;
  return false;
}

function tryMove(from, to) {
  const moves = G.chess.legalMoves().filter(m => m.from === from && m.to === to);
  if (!moves.length) return false;
  if (moves.length > 1 && moves[0].promo) { showPromo(from, to); return true; }
  commitMove(moves[0]);
  return true;
}

function commitMove(m, remote) {
  const snapshot = new Chess(G.chess.fen());
  const san = G.chess.san(m);
  G.chess.make(m);
  G.selected = null;
  G.board.clearMarks();
  G.board.clearArrow();
  G.board.sync(G.chess);
  G.board.markLast(m);
  G.board.markCheck(G.chess);

  const capture = (m.flags & 1) !== 0;
  playSfx(capture ? 'capture' : 'move');
  if (G.chess.inCheck()) playSfx('check');

  G.log.push({ san, from: m.from, to: m.to, promo: m.promo });
  renderMoveList();
  updateCaptured();
  updateClocksUI();

  classifyAsync(snapshot, m, G.log.length - 1);
  if (G.mode === 'online' && !remote) netSend({ t: 'move', from: m.from, to: m.to, promo: m.promo });

  if (G.tc && G.clockActive) {
    G.clock[G.chess.turn === 'w' ? 'b' : 'w'] += G.tc.inc;
  }

  const st = G.chess.status();
  if (st.over) {
    endGame(st.result, st.reason);
  } else {
    startClock();
    if (G.mode === 'local' && G.autoFlip) {
      G.board.setOrientation(G.chess.turn);
      G.board._syncAll = true;
      G.board.sync(G.chess, false);
      G.board.markLast(m);
      G.board.markCheck(G.chess);
      renderPlayers();
      updateClocksUI();
    }
    if (G.mode === 'ai' && G.chess.turn !== G.myColor) scheduleAi();
  }
}

/* ---------------- Promotion ---------------- */
function showPromo(from, to) {
  const color = G.chess.turn;
  const frame = $('board-frame');
  const pop = document.createElement('div');
  pop.className = 'promo-pop';
  pop.id = 'promo-pop';
  const topColor = G.board.orientation === 'w' ? 'b' : 'w';
  const [x, y] = G.board.dispXY(to);
  pop.style.left = `calc(${x * 12.5}% + 0px)`;
  pop.style.top = (y <= 3) ? `${y * 12.5}%` : 'auto';
  pop.style.bottom = (y > 3) ? `${(7 - y) * 12.5}%` : 'auto';
  const order = y <= 3 ? ['q', 'n', 'r', 'b'] : ['b', 'r', 'n', 'q'];
  pop.innerHTML = order.map(t =>
    `<button data-p="${t}"><svg viewBox="0 0 45 45"><use href="#p-${t}${color}"/></svg></button>`).join('');
  frame.appendChild(pop);
  pop.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const m = G.chess.findMove(from, to, b.dataset.p);
    pop.remove();
    if (m) commitMove(m);
  });
  setTimeout(() => {
    const close = e => { if (!pop.contains(e.target)) { pop.remove(); document.removeEventListener('pointerdown', close); } };
    document.addEventListener('pointerdown', close);
  }, 0);
}

/* ---------------- Interactions échiquier ---------------- */
function bindBoardInteractions() {
  G.board.onSquareDown = (sq, e) => {
    if (!isMyTurn()) return;
    const p = G.chess.board[sq];
    if (p && (p === p.toUpperCase() ? 'w' : 'b') === G.chess.turn) {
      selectSquare(sq, e);
    } else if (G.selected != null) {
      if (!tryMove(G.selected, sq)) { deselect(); }
    }
  };
  G.board.onSquareUp = (sq, dest, moved) => {
    if (G.selected == null) return;
    if (moved && dest !== sq) {
      if (!tryMove(G.selected, dest)) {
        const el = G.board.pieceEls.get(G.selected);
        if (el) G.board.reposition(el);
      } else {
        const el = G.board.pieceEls.get(dest);
        if (el) { el.style.transition = 'none'; G.board.reposition(el); requestAnimationFrame(() => el.style.transition = ''); }
      }
    } else if (!moved && sq !== G.selected) {
      const p = G.chess.board[sq];
      if (p && (p === p.toUpperCase() ? 'w' : 'b') === G.chess.turn) selectSquare(sq);
      else if (!tryMove(G.selected, sq)) deselect();
    }
  };
}
function selectSquare(sq, e) {
  G.selected = sq;
  G.board.clearMarks();
  if (G.log.length) G.board.markLast({ from: G.log[G.log.length - 1].from, to: G.log[G.log.length - 1].to });
  const moves = G.chess.legalMoves().filter(m => m.from === sq);
  G.board.showHints(sq, moves);
  const el = G.board.pieceEls.get(sq);
  if (el && e) {
    el.classList.add('grab');
    G.board._dragEl = el;
    G.board._moved = false;
  }
}
function deselect() {
  G.selected = null;
  G.board.clearMarks();
  if (G.log.length) G.board.markLast({ from: G.log[G.log.length - 1].from, to: G.log[G.log.length - 1].to });
  G.board.markCheck(G.chess);
}

/* ---------------- IA ---------------- */
function scheduleAi() {
  if (G.over) return;
  G.thinking = true;
  setTimeout(() => {
    if (G.over || G.mode !== 'ai') { G.thinking = false; return; }
    const depth = G.aiLevel === 0 ? 1 : G.aiLevel;
    const deadline = Date.now() + (G.aiLevel === 2 ? 1200 : 700);
    const r = searchRoot(G.chess, depth, deadline);
    G.thinking = false;
    if (!r || !r.best) return;
    let move = r.best;
    if (G.aiLevel === 0) {
      const moves = G.chess.legalMoves();
      move = moves[Math.floor(Math.random() * moves.length)];
    }
    commitMove(move);
  }, 450);
}

/* ---------------- Fin de partie ---------------- */
const REASONS = {
  checkmate: 'Échec et mat',
  stalemate: 'Pat — partie nulle',
  fifty: 'Règle des 50 coups — partie nulle',
  repetition: 'Triple répétition — partie nulle',
  material: 'Matériel insuffisant — partie nulle',
  timeout: 'Temps écoulé',
  resign: 'Par abandon',
  agreement: 'Par accord mutuel',
  disconnect: 'L\'adversaire s\'est déconnecté'
};
function endGame(result, reason) {
  if (G.over) return;
  G.over = true;
  G.result = result;
  stopClock();
  G.thinking = false;
  updateClocksUI();
  playSfx('end');
  let resText, sub;
  if (result === '1/2-1/2') { resText = 'Partie nulle'; sub = REASONS[reason] || ''; }
  else {
    const whiteWon = result === '1-0';
    const myWin = G.mode !== 'local' ? (whiteWon === (G.myColor === 'w')) : null;
    resText = whiteWon ? 'Les blancs gagnent' : 'Les noirs gagnent';
    sub = (REASONS[reason] || '') + (myWin === null ? '' : (myWin ? ' — Bien joué !' : ' — Réessaie, tu peux le faire !'));
  }
  setTimeout(() => {
    if (G.over) showEndModal(resText, sub);
  }, 700);
}
function showEndModal(resText, sub) {
  const m = showModal(`
    <h3>Partie terminée</h3>
    <div class="res">${resText}</div>
    <p>${sub}</p>
    <button class="btn btn-green" id="md-analyze">Analyser</button>
    <button class="btn btn-gray" id="md-rematch">Nouvelle partie</button>
  `);
  m.querySelector('#md-analyze').onclick = () => { closeModal(); openAnalysis(); };
  m.querySelector('#md-rematch').onclick = () => {
    closeModal();
    if (G.mode === 'online') offerRematch();
    else startGame(lastCfg);
  };
}
let lastCfg = null;
const _origStart = startGame;
startGame = function (cfg) { lastCfg = cfg; _origStart(cfg); };

/* ---------------- Analyse (fin de partie) ---------------- */
const AN = { chess: null, ply: 0, board: null };
function openAnalysis() {
  AN.chess = new Chess();
  AN.ply = 0;
  if (!AN.board) {
    AN.board = new Board({
      boardEl: $('board-an'), piecesEl: $('pieces-an'),
      clickEl: $('clicklayer-an'), interactive: false
    });
    AN.board.arrowEl = $('bestarrow-an');
  }
  AN.board.orientation = G.board ? G.board.orientation : 'w';
  AN.board.build();
  AN.board.pieceEls.clear();
  showScreen('analysis');
  renderAnalysis();
}
function renderAnalysis() {
  AN.board.sync(AN.chess, AN.ply > 0);
  AN.board.clearMarks();
  if (AN.ply > 0) {
    const e = G.log[AN.ply - 1];
    AN.board.markLast(e);
  }
  AN.board.markCheck(AN.chess);
  renderAnalysisList();
  renderAnalysisBar();
  renderGraph();
  renderSummary();
  renderBadgeAn();
}
function renderAnalysisList() {
  const el = $('movelist-an');
  let html = '';
  for (let i = 0; i < G.log.length; i += 2) {
    const w = G.log[i], b = G.log[i + 1];
    html += `<div class="mrow"><div class="mnum">${i / 2 + 1}</div>`;
    html += cellAn(w, i);
    html += b ? cellAn(b, i + 1) : '<div class="mcell"></div>';
    html += '</div>';
  }
  el.innerHTML = html;
  const cur = el.querySelector('.mcell.current');
  if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
}
function cellAn(e, idx) {
  return `<div class="mcell clickable ${idx === AN.ply - 1 ? 'current' : ''}" data-ply="${idx + 1}">
    ${iconHtml(e)}<span>${e.san}</span></div>`;
}
function renderAnalysisBar() {
  let cp = 0;
  if (AN.ply > 0 && G.log[AN.ply - 1].cls) cp = G.log[AN.ply - 1].cls.scoreAfter;
  const pct = 50 + 50 * Math.tanh(cp / 600);
  $('evalfill').style.height = pct + '%';
  $('evalnum').textContent = cp === 0 ? '' : (cp > 0 ? '+' : '') + (cp / 100).toFixed(1);
  $('evalnum').style.color = pct > 55 ? '#404040' : '#f0f0f0';
  $('evalnum').style.bottom = pct > 88 ? '4px' : 'auto';
  $('evalnum').style.top = pct > 88 ? '4px' : 'auto';
  if (AN.ply < G.log.length && G.log[AN.ply].cls && G.log[AN.ply].cls.best) {
    AN.board.drawArrow(G.log[AN.ply].cls.best.from, G.log[AN.ply].cls.best.to, '#81b64c');
  } else AN.board.clearArrow();
}
function renderGraph() {
  const cv = $('evalgraph');
  if (!cv.getContext) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#3a3835'; ctx.fillRect(0, 0, W, H);
  const n = G.log.length;
  if (!n) return;
  const pts = [0];
  for (const e of G.log) pts.push(e.cls ? Math.max(-800, Math.min(800, e.cls.scoreAfter)) : 0);
  const x = i => n === 0 ? 0 : (i / n) * W;
  const y = v => H / 2 - (v / 800) * (H / 2 - 4);
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  for (let i = 0; i <= n; i++) ctx.lineTo(x(i), y(pts[i]));
  ctx.lineTo(W, H / 2);
  ctx.closePath();
  ctx.fillStyle = '#f0f0f0';
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    if (i === 0) ctx.moveTo(x(i), y(pts[i]));
    else ctx.lineTo(x(i), y(pts[i]));
  }
  ctx.strokeStyle = '#81b64c'; ctx.lineWidth = 2; ctx.stroke();
  if (AN.ply > 0) {
    ctx.fillStyle = '#26c2a3';
    ctx.beginPath();
    ctx.arc(x(AN.ply), y(pts[AN.ply]), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}
function renderSummary() {
  const counts = {};
  for (const e of G.log) if (e.cls) counts[e.cls.type] = (counts[e.cls.type] || 0) + 1;
  const order = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];
  $('rev-summary').innerHTML = order.filter(t => counts[t]).map(t =>
    `<div class="rev-chip"><span class="micon" style="background:${LABELS[t].color}">${LABELS[t].icon === '✓' ? '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>' : LABELS[t].icon}</span><b>${counts[t]}</b> ${LABELS[t].label}${counts[t] > 1 ? 's' : ''}</div>`
  ).join('');
}
function renderBadgeAn() {
  if (AN.ply === 0) return;
  const e = G.log[AN.ply - 1];
  if (!e.cls) return;
  const badge = $('badge-an');
  const icon = badge.querySelector('.micon');
  icon.style.background = e.cls.color;
  icon.textContent = e.cls.icon === '✓' ? '' : e.cls.icon;
  if (e.cls.icon === '✓') icon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';
  if (e.cls.icon === 'book') icon.innerHTML = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M21 5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.5.3-5 1.5-1.5-1.2-3.3-1.5-5-1.5S4.1 4.9 3 6v14.65c0 .25.25.5.5.5.1 0 .15-.05.25-.05C4.8 20.55 6.3 20.3 7.5 20.3c1.7 0 3.5.3 5 1.5 1.4-.85 3.8-1.5 5.5-1.5 1.35 0 2.75.25 3.9.85.05.05.15.05.2.05.25 0 .5-.25.5-.5V6c-.6-.45-1.25-.75-2-1zm0 13.5c-1.1-.35-2.3-.5-3.5-.5-1.7 0-3.9.65-5.5 1.5V8c1.6-.85 3.8-1.5 5.5-1.5 1.2 0 2.4.15 3.5.5v11.5z"/></svg>';
  $('badge-an-label').textContent = e.cls.label + ' — ' + e.san;
  badge.classList.add('show');
  clearTimeout(badge._to);
  badge._to = setTimeout(() => badge.classList.remove('show'), 2200);
}
function anGo(ply) {
  ply = Math.max(0, Math.min(G.log.length, ply));
  if (ply === AN.ply) return;
  AN.ply = ply;
  AN.chess = new Chess();
  for (let i = 0; i < ply; i++) {
    const e = G.log[i];
    const m = AN.chess.findMove(e.from, e.to, e.promo);
    if (m) AN.chess.make(m);
  }
  renderAnalysis();
}
$('nav-first').onclick = () => anGo(0);
$('nav-prev').onclick = () => anGo(AN.ply - 1);
$('nav-next').onclick = () => anGo(AN.ply + 1);
$('nav-last').onclick = () => anGo(G.log.length);
$('movelist-an').addEventListener('click', e => {
  const c = e.target.closest('.mcell');
  if (c && c.dataset.ply) anGo(+c.dataset.ply);
});
$('btn-an-back').onclick = () => { showScreen('home'); };
document.addEventListener('keydown', e => {
  if ($('screen-analysis').classList.contains('hidden')) return;
  if (e.key === 'ArrowLeft') anGo(AN.ply - 1);
  if (e.key === 'ArrowRight') anGo(AN.ply + 1);
  if (e.key === 'Home') anGo(0);
  if (e.key === 'End') anGo(G.log.length);
});

/* ---------------- En ligne (PeerJS) ---------------- */
const Net = { peer: null, conn: null, isHost: false, code: null };
function netCleanup() {
  try { if (Net.conn) Net.conn.close(); } catch (e) { }
  try { if (Net.peer) Net.peer.destroy(); } catch (e) { }
  Net.peer = null; Net.conn = null;
}
function genCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
}
function createOnline() {
  if (typeof Peer === 'undefined') { toast('Mode en ligne indisponible : connexion internet requise.'); return; }
  netCleanup();
  Net.isHost = true;
  Net.code = genCode();
  $('room-code').textContent = Net.code;
  $('wait-overlay').classList.remove('hidden');
  Net.peer = new Peer('echduo-' + Net.code);
  Net.peer.on('open', () => { $('wait-overlay').classList.remove('hidden'); });
  Net.peer.on('error', err => {
    if (err.type === 'unavailable-id') { createOnline(); return; }
    toast('Erreur réseau : ' + err.type);
    $('wait-overlay').classList.add('hidden');
  });
  Net.peer.on('connection', conn => {
    if (Net.conn) { conn.close(); return; }
    Net.conn = conn;
    setupConn();
    const hostColor = homeState.color === 'random' ? (Math.random() < .5 ? 'w' : 'b') : homeState.color;
    conn.send({ t: 'start', tc: homeState.tc, hostColor });
    beginOnline(homeState.tc, hostColor);
  });
}
function joinOnline(code) {
  if (typeof Peer === 'undefined') { toast('Mode en ligne indisponible : connexion internet requise.'); return; }
  netCleanup();
  Net.isHost = false;
  Net.code = code;
  toast('Connexion à la partie ' + code + '…');
  Net.peer = new Peer();
  Net.peer.on('open', () => {
    Net.conn = Net.peer.connect('echduo-' + code, { reliable: true });
    setupConn();
  });
  Net.peer.on('error', err => {
    if (err.type === 'peer-unavailable') toast('Partie ' + code + ' introuvable.');
    else toast('Erreur réseau : ' + err.type);
  });
}
function setupConn() {
  Net.conn.on('open', () => { if (!Net.isHost) toast('Connecté ! En attente du début de la partie…'); });
  Net.conn.on('data', d => {
    if (d.t === 'start') beginOnline(d.tc, d.hostColor === 'w' ? 'b' : 'w');
    else if (d.t === 'move') {
      const m = G.chess.findMove(d.from, d.to, d.promo);
      if (m) commitMove(m, true);
    }
    else if (d.t === 'resign') endGame(G.myColor === 'w' ? '1-0' : '0-1', 'resign');
    else if (d.t === 'draw-offer') showDrawOffer();
    else if (d.t === 'draw-accept') endGame('1/2-1/2', 'agreement');
    else if (d.t === 'draw-decline') toast('Nulle refusée.');
    else if (d.t === 'rematch-offer') showRematchOffer();
    else if (d.t === 'rematch-accept') doRematch();
  });
  Net.conn.on('close', () => {
    if (!G.over && G.mode === 'online') endGame(G.myColor === 'w' ? '1-0' : '0-1', 'disconnect');
    Net.conn = null;
  });
}
function beginOnline(tc, myColor) {
  $('wait-overlay').classList.add('hidden');
  startGame({
    mode: 'online',
    tc,
    myColor,
    names: { w: '', b: '' }
  });
  const opp = myColor === 'w' ? 'b' : 'w';
  G.names[myColor] = 'Vous';
  G.names[opp] = 'Adversaire';
  renderPlayers();
  if (!G.tc) updateClocksUI();
}
function netSend(obj) { if (Net.conn && Net.conn.open) { try { Net.conn.send(obj); } catch (e) { } } }
function offerDraw() {
  if (G.over) return;
  if (G.mode === 'online') { netSend({ t: 'draw-offer' }); toast('Nulle proposée.'); }
  else confirmModal('Proposer nulle', 'Terminer la partie par une nulle ?', () => endGame('1/2-1/2', 'agreement'));
}
function offerResign() {
  if (G.over) return;
  const who = G.mode === 'local' ? (G.chess.turn === 'w' ? 'Les blancs' : 'Les noirs') : 'Vous';
  confirmModal('Abandon', who + ' voulez-vous vraiment ' + (G.mode === 'local' ? 'abandonner la partie' : 'abandonner') + ' ?', () => {
    if (G.mode === 'online') {
      netSend({ t: 'resign' });
      endGame(G.myColor === 'w' ? '0-1' : '1-0', 'resign');
    } else {
      endGame(G.chess.turn === 'w' ? '0-1' : '1-0', 'resign');
    }
  });
}
function offerRematch() {
  netSend({ t: 'rematch-offer' });
  toast('Revanche proposée.');
}
function showRematchOffer() {
  const m = showModal(`<h3>Revanche ?</h3><p>Ton adversaire propose une revanche.</p>
    <button class="btn btn-green" id="md-yes">Accepter</button>
    <button class="btn btn-gray" id="md-no">Refuser</button>`);
  m.querySelector('#md-yes').onclick = () => { closeModal(); netSend({ t: 'rematch-accept' }); doRematch(); };
  m.querySelector('#md-no').onclick = () => { closeModal(); netSend({ t: 'draw-decline' }); };
}
function doRematch() {
  if (G.mode !== 'online') return;
  const my = G.myColor;
  const tc = G.tc ? { base: G.tc.base / 1000, inc: (G.tc.inc || 0) / 1000 } : null;
  beginOnline(tc, my === 'w' ? 'b' : 'w');
  toast('Revanche !');
}
function showDrawOffer() {
  const m = showModal(`<h3>Proposition de nulle</h3><p>Ton adversaire propose une nulle.</p>
    <button class="btn btn-green" id="md-yes">Accepter</button>
    <button class="btn btn-gray" id="md-no">Refuser</button>`);
  m.querySelector('#md-yes').onclick = () => { closeModal(); netSend({ t: 'draw-accept' }); endGame('1/2-1/2', 'agreement'); };
  m.querySelector('#md-no').onclick = () => { closeModal(); netSend({ t: 'draw-decline' }); };
}
function confirmModal(title, text, onYes) {
  const m = showModal(`<h3>${title}</h3><p>${text}</p>
    <button class="btn btn-green" id="md-yes">Oui</button>
    <button class="btn btn-gray" id="md-no">Non</button>`);
  m.querySelector('#md-yes').onclick = () => { closeModal(); onYes(); };
  m.querySelector('#md-no').onclick = () => closeModal();
}

/* ---------------- Accueil : choix ---------------- */
const TC = [
  { label: '1 min', base: 60, inc: 0 },
  { label: '3 | 2', base: 180, inc: 2 },
  { label: '5 min', base: 300, inc: 0 },
  { label: '10 min', base: 600, inc: 0 },
  { label: '15 | 10', base: 900, inc: 10 },
  { label: 'Illimité', null: true }
];
const homeState = { tab: 'online', tc: TC[3], color: 'random', ai: 1, flip: true };

function buildSeg(id, items, activeIdx, onPick) {
  const el = $(id);
  el.innerHTML = items.map((it, i) => `<button class="${i === activeIdx ? 'active' : ''}" data-i="${i}">${it.label}</button>`).join('');
  el.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    el.querySelectorAll('button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    onPick(+b.dataset.i);
  };
}
buildSeg('tc-online', TC, 3, i => homeState.tc = TC[i]);
buildSeg('tc-ai', TC, 3, i => homeState.tc = TC[i]);
buildSeg('tc-local', TC, 3, i => homeState.tc = TC[i]);
buildSeg('color-online', [{ label: 'Aléatoire' }, { label: 'Blancs' }, { label: 'Noirs' }], 0, i => homeState.color = ['random', 'w', 'b'][i]);
buildSeg('color-ai', [{ label: 'Blancs' }, { label: 'Noirs' }, { label: 'Aléatoire' }], 0, i => homeState.color = ['w', 'b', 'random'][i]);
buildSeg('ai-level', [{ label: 'Facile' }, { label: 'Moyen' }, { label: 'Difficile' }], 1, i => homeState.ai = i);
buildSeg('flip-local', [{ label: 'Pivoter à chaque coup' }, { label: 'Fixe' }], 0, i => homeState.flip = i === 0);

document.querySelectorAll('.tabs button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    homeState.tab = b.id.replace('tab-', '');
    document.querySelectorAll('.tabpane').forEach(p => p.classList.remove('active'));
    $('pane-' + homeState.tab).classList.add('active');
    $('btn-play').textContent = homeState.tab === 'online' ? 'Créer la partie' : 'Jouer';
  };
});
$('btn-create').onclick = () => { $('online-create').classList.remove('hidden'); $('online-join').classList.add('hidden'); };
$('btn-join-show').onclick = () => { $('online-join').classList.remove('hidden'); $('online-create').classList.add('hidden'); };
$('btn-cancel-wait').onclick = () => { netCleanup(); $('wait-overlay').classList.add('hidden'); showScreen('home'); };
$('btn-join-go').onclick = () => {
  const code = $('join-code').value.trim().toUpperCase();
  if (code.length !== 4) { toast('Entre un code à 4 lettres.'); return; }
  joinOnline(code);
};
$('btn-play').onclick = () => {
  if (homeState.tab === 'online') {
    if ($('online-create').classList.contains('hidden')) { $('btn-create').click(); return; }
    createOnline();
    return;
  }
  let myColor = homeState.color;
  if (myColor === 'random') myColor = Math.random() < .5 ? 'w' : 'b';
  startGame({
    mode: homeState.tab === 'ai' ? 'ai' : 'local',
    tc: homeState.tc.null ? null : homeState.tc,
    myColor,
    aiLevel: homeState.ai,
    autoFlip: homeState.flip,
    names: homeState.tab === 'ai'
      ? { w: myColor === 'w' ? 'Vous' : 'Ordinateur', b: myColor === 'w' ? 'Ordinateur' : 'Vous' }
      : { w: 'Blancs', b: 'Noirs' }
  });
};

/* ---------------- Boutons du panneau ---------------- */
$('btn-flip').onclick = () => {
  const o = G.board.orientation === 'w' ? 'b' : 'w';
  G.board.setOrientation(o);
  G.board.sync(G.chess, false);
  G.board.clearMarks();
  if (G.log.length) G.board.markLast({ from: G.log[G.log.length - 1].from, to: G.log[G.log.length - 1].to });
  G.board.markCheck(G.chess);
  renderPlayers();
  updateClocksUI();
};
$('btn-draw').onclick = offerDraw;
$('btn-resign').onclick = offerResign;

/* ---------------- Init ---------------- */
window.addEventListener('DOMContentLoaded', () => {
  G.board = new Board({
    boardEl: $('board'), piecesEl: $('pieces'),
    clickEl: $('clicklayer'), interactive: true
  });
  G.board.arrowEl = $('bestarrow');
  bindBoardInteractions();
  G.chess = new Chess();
  G.board.sync(G.chess, false);
  showScreen('home');
});
