/* ===== Moteur d'échecs complet : règles, SAN, FEN, détection de fin ===== */
'use strict';

const FILES = 'abcdefgh';
function alg(i) { return FILES[i & 7] + ((i >> 3) + 1); }
function parseSq(s) { return FILES.indexOf(s[0]) + ((+s[1]) - 1) * 8; }

const PIECE_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

const KNIGHT_D = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING_D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISH_D = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// Flags
const F_CAP = 1, F_DBL = 2, F_EP = 4, F_CK = 8, F_CQ = 16;

class Chess {
  constructor(fen) { this.reset(); if (fen) this.loadFen(fen); }

  reset() {
    this.board = new Array(64).fill(null);
    const back = 'rnbqkbnr';
    for (let f = 0; f < 8; f++) {
      this.board[f] = back[f].toUpperCase();
      this.board[8 + f] = 'P';
      this.board[48 + f] = 'p';
      this.board[56 + f] = back[f];
    }
    this.turn = 'w';
    this.castling = { K: true, Q: true, k: true, q: true };
    this.ep = -1;
    this.half = 0;
    this.full = 1;
    this.hist = [];
    this.posCounts = {};
    this.posCounts[this.key()] = 1;
  }

  key() {
    let s = '';
    for (let i = 0; i < 64; i++) s += this.board[i] || '.';
    return s + this.turn + (this.castling.K ? 'K' : '') + (this.castling.Q ? 'Q' : '') +
      (this.castling.k ? 'k' : '') + (this.castling.q ? 'q' : '') + this.ep;
  }

  fen() {
    let rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '', empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 8 + f];
        if (!p) empty++;
        else { if (empty) { row += empty; empty = 0; } row += p; }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    const c = (this.castling.K ? 'K' : '') + (this.castling.Q ? 'Q' : '') +
      (this.castling.k ? 'k' : '') + (this.castling.q ? 'q' : '');
    return rows.join('/') + ' ' + this.turn + ' ' + (c || '-') + ' ' +
      (this.ep >= 0 ? alg(this.ep) : '-') + ' ' + this.half + ' ' + this.full;
  }

  loadFen(fen) {
    const parts = fen.trim().split(/\s+/);
    this.board = new Array(64).fill(null);
    let rank = 7, file = 0;
    for (const ch of parts[0]) {
      if (ch === '/') { rank--; file = 0; }
      else if (ch >= '1' && ch <= '8') file += +ch;
      else this.board[rank * 8 + file++] = ch;
    }
    this.turn = parts[1] || 'w';
    const c = parts[2] || '-';
    this.castling = { K: c.includes('K'), Q: c.includes('Q'), k: c.includes('k'), q: c.includes('q') };
    this.ep = (parts[3] && parts[3] !== '-') ? parseSq(parts[3]) : -1;
    this.half = +(parts[4] || 0);
    this.full = +(parts[5] || 1);
    this.hist = [];
    this.posCounts = {};
    this.posCounts[this.key()] = 1;
  }

  colorOf(p) { return p ? (p === p.toUpperCase() ? 'w' : 'b') : null; }

  kingSq(color) {
    const k = color === 'w' ? 'K' : 'k';
    for (let i = 0; i < 64; i++) if (this.board[i] === k) return i;
    return -1;
  }

  isAttacked(sq, by) {
    const b = this.board, f = sq & 7, r = sq >> 3;
    if (by === 'w') {
      if (r > 0) {
        if (f < 7 && b[sq - 7] === 'P') return true;
        if (f > 0 && b[sq - 9] === 'P') return true;
      }
    } else {
      if (r < 7) {
        if (f > 0 && b[sq + 7] === 'p') return true;
        if (f < 7 && b[sq + 9] === 'p') return true;
      }
    }
    const kn = by === 'w' ? 'N' : 'n', kg = by === 'w' ? 'K' : 'k';
    for (const [df, dr] of KNIGHT_D) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === kn) return true;
    }
    for (const [df, dr] of KING_D) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === kg) return true;
    }
    const rq = by === 'w' ? ['R', 'Q'] : ['r', 'q'];
    const bq = by === 'w' ? ['B', 'Q'] : ['b', 'q'];
    for (const [df, dr] of ROOK_D) {
      let nf = f + df, nr = r + dr;
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const p = b[nr * 8 + nf];
        if (p) { if (rq.includes(p)) return true; break; }
        nf += df; nr += dr;
      }
    }
    for (const [df, dr] of BISH_D) {
      let nf = f + df, nr = r + dr;
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        const p = b[nr * 8 + nf];
        if (p) { if (bq.includes(p)) return true; break; }
        nf += df; nr += dr;
      }
    }
    return false;
  }

  inCheck(color) {
    const k = this.kingSq(color === undefined ? this.turn : color);
    return k >= 0 && this.isAttacked(k, color === undefined ? (this.turn === 'w' ? 'b' : 'w') : (color === 'w' ? 'b' : 'w'));
  }

  genPseudo(color) {
    const moves = [], b = this.board;
    const me = color === 'w' ? 'PNBRQK' : 'pnbrqk';
    const push = (from, to, flags, promo) => moves.push({ from, to, flags: flags | (b[to] ? F_CAP : 0), promo: promo || null });
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p || !me.includes(p)) continue;
      const f = i & 7, r = i >> 3;
      const pt = p.toLowerCase();
      if (pt === 'p') {
        const dir = color === 'w' ? 1 : -1;
        const startR = color === 'w' ? 1 : 6;
        const lastR = color === 'w' ? 7 : 0;
        const one = i + dir * 8;
        if (!b[one]) {
          if ((one >> 3) === lastR) for (const pr of ['q', 'r', 'b', 'n']) push(i, one, 0, pr);
          else {
            push(i, one, 0);
            if (r === startR && !b[i + dir * 16]) push(i, i + dir * 16, F_DBL);
          }
        }
        for (const df of [-1, 1]) {
          const nf = f + df;
          if (nf < 0 || nf > 7) continue;
          const t = one + df;
          if (b[t] && this.colorOf(b[t]) !== color) {
            if ((t >> 3) === lastR) for (const pr of ['q', 'r', 'b', 'n']) push(i, t, 0, pr);
            else push(i, t, 0);
          } else if (t === this.ep) {
            push(i, t, F_EP | F_CAP);
          }
        }
      } else if (pt === 'n' || pt === 'k') {
        const dirs = pt === 'n' ? KNIGHT_D : KING_D;
        for (const [df, dr] of dirs) {
          const nf = f + df, nr = r + dr;
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          const t = nr * 8 + nf;
          if (!b[t] || this.colorOf(b[t]) !== color) push(i, t, 0);
        }
        if (pt === 'k') {
          const home = color === 'w' ? 4 : 60;
          if (i === home && !this.isAttacked(home, color === 'w' ? 'b' : 'w')) {
            const opp = color === 'w' ? 'b' : 'w';
            if (this.castling[color === 'w' ? 'K' : 'k'] && !b[home + 1] && !b[home + 2] &&
              !this.isAttacked(home + 1, opp) && !this.isAttacked(home + 2, opp)) push(i, home + 2, F_CK);
            if (this.castling[color === 'w' ? 'Q' : 'q'] && !b[home - 1] && !b[home - 2] && !b[home - 3] &&
              !this.isAttacked(home - 1, opp) && !this.isAttacked(home - 2, opp)) push(i, home - 2, F_CQ);
          }
        }
      } else {
        const dirs = pt === 'r' ? ROOK_D : pt === 'b' ? BISH_D : ROOK_D.concat(BISH_D);
        for (const [df, dr] of dirs) {
          let nf = f + df, nr = r + dr;
          while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
            const t = nr * 8 + nf;
            if (!b[t]) push(i, t, 0);
            else { if (this.colorOf(b[t]) !== color) push(i, t, 0); break; }
            nf += df; nr += dr;
          }
        }
      }
    }
    return moves;
  }

  make(m) {
    const b = this.board;
    const undo = {
      m, captured: b[m.to], capturedSq: m.to, castling: { ...this.castling },
      ep: this.ep, half: this.half, full: this.full, key: this.key()
    };
    if (m.flags & F_EP) {
      const capSq = m.to + (this.turn === 'w' ? -8 : 8);
      undo.captured = b[capSq]; undo.capturedSq = capSq;
      b[capSq] = null;
    }
    const piece = b[m.from];
    b[m.from] = null;
    b[m.to] = m.promo ? (this.turn === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
    if (m.flags & F_CK) {
      if (this.turn === 'w') { b[7] = null; b[5] = 'R'; } else { b[63] = null; b[61] = 'r'; }
    }
    if (m.flags & F_CQ) {
      if (this.turn === 'w') { b[0] = null; b[3] = 'R'; } else { b[56] = null; b[59] = 'r'; }
    }
    if (piece === 'K') { this.castling.K = false; this.castling.Q = false; }
    if (piece === 'k') { this.castling.k = false; this.castling.q = false; }
    for (const sq of [0, 7, 56, 63]) {
      if (m.from === sq || m.to === sq) {
        if (sq === 0) this.castling.Q = false;
        if (sq === 7) this.castling.K = false;
        if (sq === 56) this.castling.q = false;
        if (sq === 63) this.castling.k = false;
      }
    }
    this.ep = (m.flags & F_DBL) ? (m.from + (this.turn === 'w' ? 8 : -8)) : -1;
    this.half = (piece.toLowerCase() === 'p' || (m.flags & F_CAP)) ? 0 : this.half + 1;
    if (this.turn === 'b') this.full++;
    this.turn = this.turn === 'w' ? 'b' : 'w';
    this.hist.push(undo);
    const k = this.key();
    this.posCounts[k] = (this.posCounts[k] || 0) + 1;
    return undo;
  }

  unmake() {
    const undo = this.hist.pop();
    if (!undo) return;
    const k = this.key();
    if (this.posCounts[k]) { this.posCounts[k]--; if (this.posCounts[k] <= 0) delete this.posCounts[k]; }
    const m = undo.m, b = this.board;
    b[m.from] = m.promo ? (this.turn === 'w' ? 'p' : 'P') : b[m.to];
    b[m.to] = null;
    if (undo.captured) b[undo.capturedSq] = undo.captured;
    if (m.flags & F_CK) { if (b[m.to] === 'K' || m.to === 6) { b[5] = null; b[7] = 'R'; } else { b[61] = null; b[63] = 'r'; } }
    if (m.flags & F_CQ) { if (m.from === 4) { b[3] = null; b[0] = 'R'; } else { b[59] = null; b[56] = 'r'; } }
    this.castling = undo.castling;
    this.ep = undo.ep;
    this.half = undo.half;
    this.full = undo.full;
    this.turn = this.turn === 'w' ? 'b' : 'w';
  }

  legalMoves(color) {
    const c = color || this.turn;
    const out = [];
    for (const m of this.genPseudo(c)) {
      this.make(m);
      if (!this.isAttacked(this.kingSq(c), c === 'w' ? 'b' : 'w')) out.push(m);
      this.unmake();
    }
    return out;
  }

  san(m, legal) {
    const b = this.board;
    const p = b[m.from];
    const pt = p.toLowerCase();
    let s = '';
    if (m.flags & F_CK) s = 'O-O';
    else if (m.flags & F_CQ) s = 'O-O-O';
    else {
      const isCap = (m.flags & F_CAP) !== 0;
      if (pt === 'p') {
        if (isCap) s += FILES[m.from & 7] + 'x';
        s += alg(m.to);
        if (m.promo) s += '=' + m.promo.toUpperCase();
      } else {
        s += pt.toUpperCase();
        const others = (legal || this.legalMoves()).filter(x =>
          x.to === m.to && x.from !== m.from && b[x.from] === p);
        if (others.length) {
          const sameFile = others.some(x => (x.from & 7) === (m.from & 7));
          const sameRank = others.some(x => (x.from >> 3) === (m.from >> 3));
          if (!sameFile) s += FILES[m.from & 7];
          else if (!sameRank) s += ((m.from >> 3) + 1);
          else s += alg(m.from);
        }
        if (isCap) s += 'x';
        s += alg(m.to);
      }
    }
    this.make(m);
    const oppInCheck = this.inCheck();
    const oppMoves = this.legalMoves();
    this.unmake();
    if (oppInCheck) s += oppMoves.length === 0 ? '#' : '+';
    return s;
  }

  status() {
    const moves = this.legalMoves();
    if (moves.length === 0) {
      if (this.inCheck()) {
        return { over: true, result: this.turn === 'w' ? '0-1' : '1-0', reason: 'checkmate' };
      }
      return { over: true, result: '1/2-1/2', reason: 'stalemate' };
    }
    if (this.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty' };
    if (this.posCounts[this.key()] >= 3) return { over: true, result: '1/2-1/2', reason: 'repetition' };
    const pieces = [];
    for (const p of this.board) if (p && p.toLowerCase() !== 'k') pieces.push(p.toLowerCase());
    if (pieces.length === 0 ||
      (pieces.length === 1 && (pieces[0] === 'n' || pieces[0] === 'b'))) {
      return { over: true, result: '1/2-1/2', reason: 'material' };
    }
    if (pieces.length === 2 && pieces.every(p => p === 'b')) {
      const sqs = [];
      for (let i = 0; i < 64; i++) if (this.board[i] && this.board[i].toLowerCase() === 'b') sqs.push((i >> 3) + (i & 7));
      if (sqs[0] % 2 !== sqs[1] % 2) return { over: true, result: '1/2-1/2', reason: 'material' };
    }
    return { over: false, moves };
  }

  findMove(from, to, promo) {
    return this.legalMoves().find(m => m.from === from && m.to === to &&
      (promo ? m.promo === promo : true));
  }
}

if (typeof module !== 'undefined') module.exports = { Chess, alg, parseSq, FILES, PIECE_VAL, F_CAP, F_EP, F_CK, F_CQ };
