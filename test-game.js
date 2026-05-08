// test-game.js — exercises the pure game logic (no network deps required)
const {
  Game,
  CONTRACTS,
  validateTrio,
  validateRun,
  validateMeld,
  validateLayDown,
  buildDeck,
  shuffle,
  cardPoints,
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

console.log('--- buildDeck ---');
const deck = buildDeck(2);
eq('2 decks => 108 cards', deck.length, 108);
eq('jokers count = 4', deck.filter(c => c.joker).length, 4);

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
  { id: 'c', rank: '7', suit: 'H', joker: false }, // wrong suit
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

// Run with joker extending the end
const r8 = [
  { id: 'a', rank: '5', suit: 'S', joker: false },
  { id: 'b', rank: '6', suit: 'S', joker: false },
  { id: 'c', rank: '7', suit: 'S', joker: false },
  { id: 'j', joker: true },
];
truthy('5-6-7-joker ok (joker as 8)', validateRun(r8).ok);

console.log('\n--- validateLayDown contracts ---');
// Hand 1: 2 trios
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

console.log('\n--- Game flow integration ---');
const g = new Game('TEST', 'p1');
g.addPlayer('p1', 'Alice');
g.addPlayer('p2', 'Bob');
truthy('startGame ok', g.startGame().ok);
eq('phase = drawing', g.phase, 'drawing');
eq('turn idx = 1 (left of dealer)', g.turnIdx, 1);
eq('hand size = 6', g.players[0].hand.length, 6);

// Bob (turnIdx=1) draws from deck
const dr = g.drawFromDeck('p2');
truthy('Bob draws ok', dr.ok);
eq('phase = acting', g.phase, 'acting');
eq('Bob has 7 cards', g.players[1].hand.length, 7);
// Bob can't draw again (already drew)
truthy('Bob cannot draw twice', !g.drawFromDeck('p2').ok);
// Alice can't draw out of turn
truthy('Alice cannot draw out of turn', !g.drawFromDeck('p1').ok);

// Bob discards a card
const bobCard = g.players[1].hand[0];
const dc = g.discardCard('p2', bobCard.id);
truthy('Bob discards ok', dc.ok);
eq('Bob has 6 cards', g.players[1].hand.length, 6);
eq('phase back to drawing', g.phase, 'drawing');
eq('Turn moved to Alice', g.turnIdx, 0);

// Method shadowing check (this was a bug — make sure discard array is still array)
truthy('this.discard is array', Array.isArray(g.discard));

console.log('\n--- Lay down full flow (forced hand) ---');
// Force a known hand for testing
const g2 = new Game('FLOW', 'a');
g2.addPlayer('a', 'A');
g2.addPlayer('b', 'B');
g2.startGame();
// Turn is B (idx 1). Manually rig his hand for a Hand 1 (2 trios) layout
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
g2.phase = 'acting'; // pretend already drew

const ld = g2.layDown('b', [
  { kind: 'trio', cardIds: ['x1', 'x2', 'x3'] },
  { kind: 'trio', cardIds: ['x4', 'x5', 'x6'] },
]);
truthy('Lay down hand 1 ok', ld.ok);
truthy('B is laid', g2.players[1].laid);
eq('B has 1 card left', g2.players[1].hand.length, 1);

// Discard the leftover -> goes out
const out = g2.discardCard('b', 'extra');
truthy('Discard leftover ok', out.ok);
truthy('B went out', out.wentOut);
eq('Phase = between-rounds', g2.phase, 'between-rounds');
eq('B scored 0 this hand', g2.players[1].scoresByHand[0], 0);
truthy('A got penalty points', g2.players[0].scoresByHand[0] > 0);
eq('handIndex advanced to 1', g2.handIndex, 1);
eq('Next contract is Hand 2', g2.contract.label, '1 trio + 1 run');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
