/* ===== Moteur d'évaluation + recherche alpha-beta + classification des coups ===== */
'use strict';

/* Tables en ordre visuel (ligne 0 = rangée 8). Pour les blancs on inverse. */
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    10, 10, 20, 30, 30, 20, 10, 10,
    5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, -5, -10, 0, 0, -10, -5, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -20, -10, -10, -10, -10, -10, -10, -20],
  r: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 5, 5, 0, 0, 0],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 30, 10, 0, 0, 10, 30, 20],
  kEnd: [
    -50, -40, -30, -20, -20, -30, -40, -50,
    -30, -20, -10, 0, 0, -10, -20, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30,
    -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30,
    -50, -30, -30, -30, -30, -30, -30, -50]
};

function visualIdx(i) { return (7 - (i >> 3)) * 8 + (i & 7); }

function evaluate(game) {
  const b = game.board;
  let score = 0, phase = 0;
  for (let i = 0; i < 64; i++) {
    const p = b[i];
    if (!p) continue;
    const pt = p.toLowerCase();
    const white = p === p.toUpperCase();
    if (pt !== 'p' && pt !== 'k') phase += 1;
    const v = PIECE_VAL[pt];
    if (pt === 'k') continue;
    const pst = PST[pt][white ? visualIdx(i) : i];
    score += (white ? 1 : -1) * (v + pst);
  }
  const endgame = phase <= 6;
  const kings = { w: game.kingSq('w'), b: game.kingSq('b') };
  if (kings.w >= 0) score += PST[endgame ? 'kEnd' : 'k'][visualIdx(kings.w)];
  if (kings.b >= 0) score -= PST[endgame ? 'kEnd' : 'k'][kings.b];
  return game.turn === 'w' ? score : -score;
}

const MATE = 100000;

function moveOrderKey(game, m) {
  let s = 0;
  if (m.promo) s += 900;
  if (m.flags & 1) s += 10 * PIECE_VAL[game.board[m.to] ? game.board[m.to].toLowerCase() : 'p'] - PIECE_VAL[game.board[m.from].toLowerCase()];
  return s;
}

function quiesce(game, alpha, beta, depth) {
  const stand = evaluate(game);
  if (stand >= beta) return beta;
  if (stand > alpha) alpha = stand;
  if (depth <= 0) return alpha;
  const caps = game.legalMoves().filter(m => m.flags & 1)
    .sort((a, b) => moveOrderKey(game, b) - moveOrderKey(game, a));
  for (const m of caps) {
    game.make(m);
    const sc = -quiesce(game, -beta, -alpha, depth - 1);
    game.unmake();
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

function negamax(game, depth, alpha, beta, nodes) {
  nodes.n++;
  if (nodes.n > 400000) return evaluate(game);
  if (depth === 0) return quiesce(game, alpha, beta, 4);
  const moves = game.legalMoves().sort((a, b) => moveOrderKey(game, b) - moveOrderKey(game, a));
  if (moves.length === 0) {
    return game.inCheck() ? -MATE + (10 - depth) : 0;
  }
  for (const m of moves) {
    game.make(m);
    const sc = -negamax(game, depth - 1, -beta, -alpha, nodes);
    game.unmake();
    if (sc >= beta) return beta;
    if (sc > alpha) alpha = sc;
  }
  return alpha;
}

/* Recherche racine : renvoie le meilleur coup, son score et le 2e meilleur score */
function searchRoot(game, depth, deadline) {
  const nodes = { n: 0 };
  let moves = game.legalMoves().sort((a, b) => moveOrderKey(game, b) - moveOrderKey(game, a));
  if (moves.length === 0) return null;
  let best = null, bestScore = -Infinity, second = -Infinity;
  for (const m of moves) {
    game.make(m);
    let sc;
    const oppMoves = game.legalMoves();
    if (oppMoves.length === 0 && game.inCheck()) sc = MATE - 5;
    else sc = -negamax(game, depth - 1, -Infinity, Infinity, nodes);
    game.unmake();
    if (Date.now() > deadline) break;
    if (sc > bestScore) { second = bestScore; bestScore = sc; best = m; }
    else if (sc > second) second = sc;
  }
  return { best, score: bestScore, second, nodes: nodes.n };
}

/* SEE simplifié : perte matérielle si la pièce jouée se fait prendre */
function seeLoss(game, m) {
  const moved = game.board[m.from].toLowerCase();
  const gain = (m.flags & 1) ? PIECE_VAL[(m.flags & 4) ? 'p' : game.board[m.to].toLowerCase()] : 0;
  const val = PIECE_VAL[moved] - gain;
  if (val <= 0) return 0;
  const attacked = game.isAttacked(m.to, game.turn === 'w' ? 'b' : 'w');
  if (!attacked) return 0;
  const defended = (() => {
    const savedTurn = game.turn;
    game.make(m);
    const def = game.isAttacked(m.to, savedTurn);
    game.unmake();
    return def;
  })();
  if (!defended) return val;
  return val; // attaquée et défendue : échange au perte de la pièce
}

/* Mini-livre d'ouvertures */
const BOOK = new Set([
  'e4', 'e5', 'd4', 'd5', 'Nf3', 'c4', 'Nc3', 'g3', 'b3', 'e3', 'd3', 'c3', 'f4', 'b4', 'a3', 'h3', 'g4', 'h4',
  'c5', 'e6', 'Nf6', 'd6', 'Nc6', 'g6', 'a6', 'b6', 'h6', 'f5', 'd7d6', 'c6', 'Bf8g7',
  'Bc8g4', 'Nb8d7', 'Bf1e2', 'Bf1c4', 'Bf1b5', 'Bc1g5', 'Bc1f4', 'Bc1e3', 'Bc1b2', 'Bc1d2',
  'e4e5', 'd4d5', 'd4e5', 'd4c6', 'd4c5', 'e4c5', 'e4e6', 'e4c6', 'e4d5', 'e4d6', 'e4g6', 'e4a6', 'e4b6', 'e4f5', 'e4h6',
  'O-O', 'O-O-O', 'exd5', 'exd4', 'dxe5', 'dxc4', 'Nf3xe5', 'Nf3d4', 'Nf3g5', 'Nf3e4', 'Nf3h4',
  'Nb1c3', 'Ng1f3', 'Nb8c6', 'Ng8f6', 'e2e4', 'e2e5', 'd2d4', 'd7d5', 'c2c4', 'c7c5', 'g1f3', 'b1c3', 'g8f6', 'b8c6'
]);

function classifyMove(gameBefore, move, depth, deadline) {
  const mover = gameBefore.turn;
  const r1 = searchRoot(gameBefore, depth, deadline);
  if (!r1) return { type: 'forced', label: 'Forcé', icon: 'forced', cls: 'forced' };
  const san = gameBefore.san(move);
  if (gameBefore.full <= 5 && BOOK.has(san) && r1.score > -MATE / 2) {
    const san2 = san;
    return finish(gameBefore, move, mover, r1, 0, 'book', san2);
  }
  gameBefore.make(move);
  const r2 = searchRoot(gameBefore, depth, deadline);
  gameBefore.unmake();
  const after = r2 ? -r2.score : evaluate(gameBefore);
  const lost = Math.max(0, r1.score - after);
  const cpLost = Math.round(lost);

  const isBest = r1.best && move.from === r1.best.from && move.to === r1.best.to && move.promo === r1.best.promo;
  const sac = seeLoss(gameBefore, move) >= 150;
  const onlyMove = (r1.score - (r1.second === -Infinity ? r1.score : r1.second)) >= 110;

  let type;
  if (cpLost > 450) type = 'blunder';
  else if (cpLost > 220) type = 'mistake';
  else if (cpLost > 110) type = 'inaccuracy';
  else if (sac && cpLost <= 40 && (isBest || cpLost <= 15)) type = 'brilliant';
  else if (isBest && onlyMove && r1.score > -100) type = 'great';
  else if (isBest || cpLost <= 10) type = 'best';
  else if (cpLost <= 45) type = 'excellent';
  else type = 'good';

  return finish(gameBefore, move, mover, r1, after, type, san);
}

const LABELS = {
  brilliant: { label: 'Coup brillant', icon: '!!', color: '#26c2a3' },
  great: { label: 'Excellent choix', icon: '!', color: '#749bbf' },
  best: { label: 'Meilleur coup', icon: '✓', color: '#81b64c' },
  excellent: { label: 'Excellent', icon: '!', color: '#95b776' },
  good: { label: 'Bon coup', icon: '✓', color: '#96af8b' },
  book: { label: 'Coup de théorie', icon: 'book', color: '#a88865' },
  inaccuracy: { label: 'Imprécision', icon: '?!', color: '#f7c631' },
  mistake: { label: 'Erreur', icon: '?', color: '#e8903a' },
  blunder: { label: 'Grosse erreur', icon: '??', color: '#fa412d' },
  forced: { label: 'Coup forcé', icon: '→', color: '#9e9c9a' }
};

function finish(gameBefore, move, mover, r1, after, type, san) {
  const white = mover === 'w' ? r1.score : -r1.score;
  const afterWhite = mover === 'w' ? after : -after;
  return {
    type, san,
    scoreBefore: white,
    scoreAfter: afterWhite,
    best: r1.best ? { from: r1.best.from, to: r1.best.to, promo: r1.best.promo } : null,
    bestSan: r1.best ? gameBefore.san(r1.best) : null,
    ...LABELS[type]
  };
}

if (typeof module !== 'undefined') module.exports = { evaluate, searchRoot, negamax, classifyMove, LABELS };
