// test-game.js — exercises the pure game logic (no network deps required)
const {
  Game,
  CONTRACTS,
  validateTrio,
  validateRun,
  validateMeld,
  validateLayDown,
  buildDeck,
  decksForPlayers,
  shuffle,
  cardPoints,
  findJokerSwap,
  findLayDown,
} = require('./game');

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log('  ✓', name); }
  else    { fail++; console.log('  ✗', name, '\n     got:', got, '\n    want:', want); }
}
function truthy(name, v) {
  if (v) { pass++; console.log('  ✓', name); }
  else    { fail++; console.log('  ✗', name, '— value:', v); }
}

console.log('--- buildDeck (3 jokers per deck) ---');
const deck1 = buildDeck(1, 3);
eq('1 deck => 55 cards (52 + 3 jokers)', deck1.length, 55);
eq('1 deck jokers = 3', deck1.filter(c => c.joker).length, 3);
const deck2 = buildDeck(2, 3);
eq('2 decks => 110 cards', deck2.length, 110);
eq('2 decks jokers = 6', deck2.filter(c => c.joker).length, 6);
const deck3 = buildDeck(3, 3);
eq('3 decks => 165 cards', deck3.length, 165);

console.log('\n--- decksForPlayers (ceil(n/2)) ---');
eq('2 players => 1 deck', decksForPlayers(2), 1);
eq('3 players => 2 decks', decksForPlayers(3), 2);
eq('4 players => 2 decks', decksForPlayers(4), 2);
eq('5 players => 3 decks', decksForPlayers(5), 3);
eq('6 players => 3 decks', decksForPlayers(6), 3);

console.log('\n--- card points ---');
eq('joker = 50', cardPoints({ joker: true }), 50);
eq('A = 20', cardPoints({ rank: 'A', suit: 'S', joker: false }), 20);
eq('K = 10', cardPoints({ rank: 'K', suit: 'S', joker: false }), 10);
eq('2 = 5',  cardPoints({ rank: '2', suit: 'S', joker: false }), 5);
eq('10 = 10', cardPoints({ rank: '10', suit: 'S', joker: false }), 10);
eq('9 = 5',  cardPoints({ rank: '9', suit: 'S', joker: false }), 5);

console.log('\n--- validateTrio ---');
const t1 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '5', suit: 'H', joker: false },
  { id: 'c', rank: '5', suit: 'D', joker: false },
];
truthy('three 5s ok', validateTrio(t1).ok);
const t2 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '5', suit: 'H', joker: false },
  { id: 'j', joker: true },
];
truthy('two 5s + joker ok', validateTrio(t2).ok);
const t3 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'H', joker: false },
  { id: 'c', rank: '5', suit: 'D', joker: false },
];
truthy('5,6,5 fails', !validateTrio(t3).ok);
truthy('two cards fails', !validateTrio(t1.slice(0, 2)).ok);

console.log('\n--- validateRun ---');
const r1 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'S', joker: false },
  { id: 'c', rank: '7', suit: 'S', joker: false },
  { id: 'd', rank: '8', suit: 'S', joker: false },
];
truthy('5-6-7-8 spades ok', validateRun(r1).ok);
const r2 = [
  { id: 'a', rank: 'J', suit: 'H', joker: false },
  { id: 'b', rank: 'Q', suit: 'H', joker: false },
  { id: 'c', rank: 'K', suit: 'H', joker: false },
  { id: 'd', rank: 'A', suit: 'H', joker: false },
];
truthy('J-Q-K-A hearts (ace high) ok', validateRun(r2).ok);
const r3 = [
  { id: 'a', rank: 'A', suit: 'D', joker: false },
  { id: 'b', rank: '2', suit: 'D', joker: false },
  { id: 'c', rank: '3', suit: 'D', joker: false },
  { id: 'd', rank: '4', suit: 'D', joker: false },
];
truthy('A-2-3-4 diamonds (ace low) ok', validateRun(r3).ok);
const r4 = [
  { id: 'a', rank: 'K', suit: 'C', joker: false },
  { id: 'b', rank: 'A', suit: 'C', joker: false },
  { id: 'c', rank: '2', suit: 'C', joker: false },
  { id: 'd', rank: '3', suit: 'C', joker: false },
];
truthy('K-A-2-3 (wraparound) FAILS', !validateRun(r4).ok);
const r5 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'S', joker: false },
  { id: 'c', rank: '7', suit: 'H', joker: false },
  { id: 'd', rank: '8', suit: 'S', joker: false },
];
truthy('mixed suit FAILS', !validateRun(r5).ok);
const r6 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'j', joker: true },
  { id: 'c', rank: '7', suit: 'S', joker: false },
  { id: 'd', rank: '8', suit: 'S', joker: false },
];
truthy('5-joker-7-8 (joker as 6) ok', validateRun(r6).ok);
const r7 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'S', joker: false },
  { id: 'c', rank: '7', suit: 'S', joker: false },
];
truthy('only 3 cards run FAILS (need 4)', !validateRun(r7).ok);
const r8 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'S', joker: false },
  { id: 'c', rank: '7', suit: 'S', joker: false },
  { id: 'j', joker: true },
];
truthy('5-6-7-joker ok (joker as 8)', validateRun(r8).ok);

// Two consecutive jokers should FAIL
const r9 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'j1', joker: true },
  { id: 'j2', joker: true },
  { id: 'd', rank: '8', suit: 'S', joker: false },
];
truthy('two consecutive jokers FAILS', !validateRun(r9).ok);

console.log('\n--- validateLayDown contracts ---');
const layH1 = [
  { kind: 'trio', cards: t1 },
  { kind: 'trio', cards: [
    { id: 'd', rank: '7', suit: 'S', joker: false },
    { id: 'e', rank: '7', suit: 'H', joker: false },
    { id: 'f', rank: '7', suit: 'C', joker: false },
  ]},
];
truthy('Hand 1 lay down 2 trios ok', validateLayDown(layH1, CONTRACTS[0]).ok);
truthy('Hand 1 with only 1 trio fails', !validateLayDown([layH1[0]], CONTRACTS[0]).ok);
truthy('Hand 1 with 1 trio + 1 run fails', !validateLayDown([
  layH1[0],
  { kind: 'run', cards: r1 },
], CONTRACTS[0]).ok);

console.log('\n--- Hand deal counts (official rules: 7..13) ---');
eq('CONTRACT 1 deal = 7',  CONTRACTS[0].deal, 7);
eq('CONTRACT 2 deal = 8',  CONTRACTS[1].deal, 8);
eq('CONTRACT 3 deal = 9',  CONTRACTS[2].deal, 9);
eq('CONTRACT 4 deal = 10', CONTRACTS[3].deal, 10);
eq('CONTRACT 5 deal = 11', CONTRACTS[4].deal, 11);
eq('CONTRACT 6 deal = 12', CONTRACTS[5].deal, 12);
eq('CONTRACT 7 deal = 13', CONTRACTS[6].deal, 13);

console.log('\n--- Game flow integration ---');
const g = new Game('TEST', 'p1');
g.addPlayer('p1', 'Alice');
g.addPlayer('p2', 'Bob');
truthy('startGame ok', g.startGame().ok);
eq('phase = drawing', g.phase, 'drawing');
eq('turn idx = 1 (left of dealer)', g.turnIdx, 1);
eq('hand size = 7 (Hand 1 deal)', g.players[0].hand.length, 7);

const dr = g.drawFromDeck('p2');
truthy('Bob draws ok', dr.ok);
eq('phase = acting', g.phase, 'acting');
eq('Bob has 8 cards', g.players[1].hand.length, 8);
truthy('Bob cannot draw twice', !g.drawFromDeck('p2').ok);
truthy('Alice cannot draw out of turn', !g.drawFromDeck('p1').ok);

// Bob discards (this opens contra-window since contraEnabled by default)
const bobCard = g.players[1].hand[0];
const dc = g.discardCard('p2', bobCard.id);
truthy('Bob discards ok', dc.ok);
truthy('contra window opened', dc.contraOpened === true);
eq('phase = contra-window', g.phase, 'contra-window');
// Resolve contra without any requesters
g.resolveContra();
eq('Bob has 7 cards', g.players[1].hand.length, 7);
eq('phase back to drawing', g.phase, 'drawing');
eq('Turn moved to Alice', g.turnIdx, 0);
truthy('this.discard is array', Array.isArray(g.discard));

console.log('\n--- Contra disabled: turn passes immediately ---');
const gNoContra = new Game('NOCON', 'p1');
gNoContra.addPlayer('p1', 'A');
gNoContra.addPlayer('p2', 'B');
gNoContra.updateSettings('p1', { contraEnabled: false });
gNoContra.startGame();
gNoContra.drawFromDeck('p2');
const cardId = gNoContra.players[1].hand[0].id;
const dc2 = gNoContra.discardCard('p2', cardId);
truthy('discard ok with contra disabled', dc2.ok);
truthy('NO contra window', !dc2.contraOpened);
eq('phase = drawing immediately', gNoContra.phase, 'drawing');
eq('turn = Alice', gNoContra.turnIdx, 0);

console.log('\n--- Contra: another player robs ---');
const gC = new Game('CON', 'p1');
gC.addPlayer('p1', 'A');
gC.addPlayer('p2', 'B');
gC.addPlayer('p3', 'C');
gC.startGame();
// turnIdx starts at 1 (B)
gC.drawFromDeck('p2');
const bDeckCount = gC.deck.length;
const cHandLenBefore = gC.players[2].hand.length;
const bDiscardCardId = gC.players[1].hand[0].id;
gC.discardCard('p2', bDiscardCardId);
eq('contra phase', gC.phase, 'contra-window');
// Player C requests contra
const rq = gC.requestContra('p3');
truthy('C requested ok', rq.ok);
gC.resolveContra();
eq('C has +2 cards (discard + penalty)', gC.players[2].hand.length, cHandLenBefore + 2);
eq('B discard pile no longer holds the card', gC.discard.find(c => c.id === bDiscardCardId), undefined);
eq('deck went down by 1', gC.deck.length, bDeckCount - 1);
eq('phase = drawing (turn passes normally)', gC.phase, 'drawing');

console.log('\n--- Lay down + close same turn = -10 ---');
const g2 = new Game('FLOW', 'a');
g2.addPlayer('a', 'A');
g2.addPlayer('b', 'B');
g2.updateSettings('a', { contraEnabled: false }); // simplify
g2.startGame();
const trio1 = [
  { id: 'x1', rank: '5', suit: 'S', joker: false },
  { id: 'x2', rank: '5', suit: 'H', joker: false },
  { id: 'x3', rank: '5', suit: 'D', joker: false },
];
const trio2 = [
  { id: 'x4', rank: '9', suit: 'S', joker: false },
  { id: 'x5', rank: '9', suit: 'H', joker: false },
  { id: 'x6', rank: '9', suit: 'C', joker: false },
];
g2.players[1].hand = [...trio1, ...trio2, { id: 'extra', rank: '2', suit: 'C', joker: false }];
g2.phase = 'acting';

const ld = g2.layDown('b', [
  { kind: 'trio', cardIds: ['x1', 'x2', 'x3'] },
  { kind: 'trio', cardIds: ['x4', 'x5', 'x6'] },
]);
truthy('Lay down hand 1 ok', ld.ok);
truthy('B is laid', g2.players[1].laid);
truthy('B laidThisTurn = true', g2.players[1].laidThisTurn);
eq('B has 1 card left', g2.players[1].hand.length, 1);

const out = g2.discardCard('b', 'extra');
truthy('Discard leftover ok', out.ok);
truthy('B went out', out.wentOut);
eq('Phase = between-rounds', g2.phase, 'between-rounds');
eq('B scored -10 (down + closed)', g2.players[1].scoresByHand[0], -10);
truthy('A got penalty points', g2.players[0].scoresByHand[0] > 0);
eq('handIndex advanced to 1', g2.handIndex, 1);
eq('Next contract is Hand 2', g2.contract.label, '1 trio + 1 run');

console.log('\n--- Lay down on earlier turn = 0 (no -10) ---');
// Use _endHand directly to verify the bonus rule, decoupled from full turn cycle.
const g4 = new Game('NB2', 'a');
g4.addPlayer('a', 'A');
g4.addPlayer('b', 'B');
g4.updateSettings('a', { contraEnabled: false });
g4.startGame();
// Pretend B previously laid down (laid=true) and a turn passed, so laidThisTurn=false
g4.players[1].laid = true;
g4.players[1].laidThisTurn = false; // simulate "laid on an earlier turn"
g4.players[1].hand = []; // empty hand = went out
// The other player has some cards
g4.players[0].hand = [{ id: 'leftover', rank: 'A', suit: 'S', joker: false }];
g4._endHand('b', false);
eq('B scored 0 (laid earlier, not same turn)', g4.players[1].scoresByHand[0], 0);
eq('A scored 20 (Ace leftover)', g4.players[0].scoresByHand[0], 20);

// Sanity: same setup but laidThisTurn=true => -10
const g5 = new Game('NB3', 'a');
g5.addPlayer('a', 'A');
g5.addPlayer('b', 'B');
g5.updateSettings('a', { contraEnabled: false });
g5.startGame();
g5.players[1].laid = true;
g5.players[1].laidThisTurn = true;
g5.players[1].hand = [];
g5.players[0].hand = [{ id: 'leftover', rank: 'A', suit: 'S', joker: false }];
g5._endHand('b', false);
eq('B scored -10 (laid + closed same turn)', g5.players[1].scoresByHand[0], -10);

console.log('\n--- findJokerSwap ---');
const meld = {
  kind: 'run',
  cards: [
    { id: 'a', rank: '5', suit: 'S', joker: false },
    { id: 'jx', joker: true },
    { id: 'c', rank: '7', suit: 'S', joker: false },
    { id: 'd', rank: '8', suit: 'S', joker: false },
  ],
};
const handCardSix = { id: 'h', rank: '6', suit: 'S', joker: false };
const handCardSeven = { id: 'h', rank: '7', suit: 'S', joker: false };
const handCardSixHearts = { id: 'h', rank: '6', suit: 'H', joker: false };
const swap = findJokerSwap(meld, handCardSix);
truthy('6S can swap with joker (rep. 6)', swap && swap.jokerCardId === 'jx');
truthy('7S cannot swap (no joker slot for 7)', !findJokerSwap(meld, handCardSeven));
truthy('6H wrong suit cannot swap', !findJokerSwap(meld, handCardSixHearts));

console.log('\n--- findLayDown hint ---');
const handHint = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '5', suit: 'H', joker: false },
  { id: 'c', rank: '5', suit: 'D', joker: false },
  { id: 'd', rank: '7', suit: 'S', joker: false },
  { id: 'e', rank: '7', suit: 'H', joker: false },
  { id: 'f', rank: '7', suit: 'C', joker: false },
  { id: 'g', rank: 'K', suit: 'D', joker: false },
];
const found = findLayDown(handHint, CONTRACTS[0]);
truthy('Hint finds 2 trios in hand', !!found);
const handNoHint = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'H', joker: false },
  { id: 'c', rank: '7', suit: 'D', joker: false },
];
const notFound = findLayDown(handNoHint, CONTRACTS[0]);
truthy('No hint when impossible', !notFound);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
