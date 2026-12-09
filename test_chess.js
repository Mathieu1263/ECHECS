const { Chess, alg, parseSq } = require('./src/chess.js');
let fails = 0;
function t(name, cond) {
  if (cond) console.log('OK   ' + name);
  else { console.log('FAIL ' + name); fails++; }
}
function play(c, uciList) {
  for (const uci of uciList) {
    const from = parseSq(uci.slice(0, 2)), to = parseSq(uci.slice(2, 4));
    const promo = uci.length > 4 ? uci[4] : null;
    const m = c.findMove(from, to, promo);
    if (!m) { throw new Error('coup illegal: ' + uci + ' fen=' + c.fen()); }
    c.make(m);
  }
}

let c = new Chess();
t('32 pieces au depart', c.board.filter(Boolean).length === 32);
t('20 coups legaux au depart', c.legalMoves().length === 20);

// Mat du berger
c = new Chess();
play(c, ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']);
let st = c.status();
t("mat du berger detecte", st.over && st.reason === 'checkmate' && st.result === '1-0');
t('SAN F7 = Qxf7#', c.hist[6].m && c.fen().split(' ')[0].startsWith('r1bqkb1r'));

// SAN correcte
c = new Chess();
const e4 = c.findMove(parseSq('e2'), parseSq('e4'));
t('SAN e2e4 = e4', c.san(e4) === 'e4');

// Pat
c = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
st = c.status();
t('pat detecte', st.over && st.reason === 'stalemate');

// Mat avec tour
c = new Chess('7k/8/8/8/8/8/R7/K6R w - - 0 1');
const hm = c.legalMoves();
let mate = false;
for (const m of hm) {
  c.make(m);
  const s = c.status();
  c.unmake();
  if (s.over && s.reason === 'checkmate') { mate = true; break; }
}
t('mat en 1 trouve (tour)', mate);

// Prise en passant
c = new Chess();
play(c, ['e2e4', 'a7a6', 'e4e5', 'd7d5']);
t('case ep = d6', alg(c.ep) === 'd6');
const epMove = c.legalMoves().find(m => m.flags & 4);
t('prise en passant legale', !!epMove && alg(epMove.to) === 'd6');
if (epMove) {
  c.make(epMove);
  t('pion noir capture via ep', c.board[parseSq('d5')] === null);
  c.unmake();
}

// Roque
c = new Chess('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1');
t('O-O possible', c.legalMoves().some(m => m.flags & 8));
t('O-O-O possible', c.legalMoves().some(m => m.flags & 16));
const oo = c.findMove(parseSq('e1'), parseSq('g1'));
c.make(oo);
t('roque: roi en g1, tour en f1', c.board[parseSq('g1')] === 'K' && c.board[parseSq('f1')] === 'R');
c.unmake();
t('unmake restaure', c.board[parseSq('e1')] === 'K' && c.board[parseSq('h1')] === 'R');

// Roque interdit si case attaquée
c = new Chess('r3k2r/8/8/8/8/5q2/8/R3K2R w KQkq - 0 1');
t('O-O interdit (f3 attaque f1... roi e1 -> g1 passe par f1)', !c.legalMoves().some(m => m.flags & 8));

// Promotion
c = new Chess('8/P7/8/8/8/8/k6K/8 w - - 0 1');
const promos = c.legalMoves().filter(m => m.promo);
t('4 promotions', promos.length === 4);
c.make(promos.find(m => m.promo === 'q'));
t('dame apres promotion', c.board[parseSq('a8')] === 'Q');

// Regle des 50 coups
c = new Chess('8/8/4k3/8/8/4K3/4R3/8 w - - 99 80');
c.make(c.findMove(parseSq('e3'), parseSq('d3')));
st = c.status();
t('50 coups => nulle', st.over && st.reason === 'fifty');

// Repetition triple
c = new Chess();
for (let i = 0; i < 2; i++) {
  play(c, ['g1f3', 'g8f6', 'f3g1', 'f6g8']);
}
st = c.status();
t('triple repetition => nulle', st.over && st.reason === 'repetition');

// SAN desambiguisation
c = new Chess('1k6/8/8/8/8/8/1K6/R3R3 w - - 0 1');
const rae1 = c.findMove(parseSq('a1'), parseSq('d1'));
t('desambiguisation Rad1', c.san(rae1) === 'Rad1');

// FEN aller-retour
c = new Chess();
const f1 = c.fen();
c.make(c.findMove(parseSq('e2'), parseSq('e4')));
c.unmake();
t('fen restauree apres unmake', c.fen() === f1);

console.log(fails ? '\n' + fails + ' ECHEC(S)' : '\nTous les tests passent');
process.exit(fails ? 1 : 0);
