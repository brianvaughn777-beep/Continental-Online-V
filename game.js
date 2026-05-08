// game.js — Continental card game logic
// Rules implemented (Spanish "Continental" / Fournier style):
//   7 hands. Each hand has a contract that must be met to "go down":
//     1) 2 trios          (deal  6)
//     2) 1 trio + 1 run   (deal  7)
//     3) 2 runs           (deal  8)
//     4) 3 trios          (deal  9)
//     5) 2 trios + 1 run  (deal 10)
//     6) 1 trio + 2 runs  (deal 11)
//     7) 3 runs           (deal 12)
//   Trio  = 3 cards of the same rank (suits don't matter)
//   Run   = 4+ consecutive cards of the same suit
//   Jokers are wild. A run can use jokers; a trio can use jokers.
//   A run cannot wrap around the Ace (Q-K-A is fine, K-A-2 is not).
//   On your turn: draw 1 (from deck or top of discard) → optionally lay down
//   if your contract is met → optionally lay off cards onto existing melds
//   (your own or other players') → discard 1 to end your turn.
//   The round ends when a player goes out (empties their hand). Everyone
//   else's remaining cards are scored against them:
//     2-9 = 5,  10/J/Q/K = 10,  A = 20,  Joker = 50.
//   After 7 hands, lowest total wins.

const SUITS = ['S', 'H', 'D', 'C']; // Spades, Hearts, Diamonds, Clubs
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const CONTRACTS = [
  { hand: 1, deal: 6,  trios: 2, runs: 0, label: '2 trios' },
  { hand: 2, deal: 7,  trios: 1, runs: 1, label: '1 trio + 1 run' },
  { hand: 3, deal: 8,  trios: 0, runs: 2, label: '2 runs' },
  { hand: 4, deal: 9,  trios: 3, runs: 0, label: '3 trios' },
  { hand: 5, deal: 10, trios: 2, runs: 1, label: '2 trios + 1 run' },
  { hand: 6, deal: 11, trios: 1, runs: 2, label: '1 trio + 2 runs' },
  { hand: 7, deal: 12, trios: 0, runs: 3, label: '3 runs' },
];

function cardId(deck, suit, rank) { return `${deck}-${suit}${rank}`; }

function buildDeck(numDecks = 2) {
  const cards = [];
  for (let d = 0; d < numDecks; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) {
        cards.push({ id: cardId(d, s, r), suit: s, rank: r, joker: false });
      }
    }
    // 2 jokers per deck
    cards.push({ id: `${d}-J1`, suit: null, rank: null, joker: true });
    cards.push({ id: `${d}-J2`, suit: null, rank: null, joker: true });
  }
  return cards;
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function cardPoints(card) {
  if (card.joker) return 50;
  if (card.rank === 'A') return 20;
  if (['10', 'J', 'Q', 'K'].includes(card.rank)) return 10;
  return 5;
}

function rankIndex(r) { return RANKS.indexOf(r); }

// Validate a trio: 3+ cards, all same rank (jokers wild)
// Returns { ok: true } or { ok: false, reason }
function validateTrio(cards) {
  if (!cards || cards.length < 3) return { ok: false, reason: 'Trio needs at least 3 cards' };
  const naturals = cards.filter(c => !c.joker);
  const jokers = cards.length - naturals.length;
  if (naturals.length === 0) return { ok: false, reason: 'Trio must have at least one natural card' };
  const rank = naturals[0].rank;
  if (!naturals.every(c => c.rank === rank)) return { ok: false, reason: 'All natural cards in a trio must share rank' };
  // No more jokers than naturals (common house rule to keep it sane)
  if (jokers > naturals.length) return { ok: false, reason: 'Too many jokers in trio' };
  return { ok: true, kind: 'trio', rank };
}

// Validate a run: 4+ cards, same suit, consecutive ascending; jokers wild.
// No wrap around Ace. Ace can be low (A,2,3,4) or high (10,J,Q,K,A).
// Returns { ok: true, kind:'run', suit, low, high } or { ok:false }
function validateRun(cards) {
  if (!cards || cards.length < 4) return { ok: false, reason: 'Run needs at least 4 cards' };
  const naturals = cards.filter(c => !c.joker);
  const jokers = cards.length - naturals.length;
  if (naturals.length === 0) return { ok: false, reason: 'Run must have at least one natural card' };
  const suit = naturals[0].suit;
  if (!naturals.every(c => c.suit === suit)) return { ok: false, reason: 'All naturals in a run must share suit' };
  if (jokers > naturals.length) return { ok: false, reason: 'Too many jokers in run' };

  // We need to find positions for each natural card such that:
  //   positions are within [0..12] (rank index 0=A,1=2,...,12=K)
  //   OR using Ace-high: positions [1..13] where 13 = Ace high
  //   positions are distinct, and gaps can be filled by jokers
  //   total span = cards.length

  // Try Ace-low first, then Ace-high if any aces present.
  // Ace-low:  positions 1..13 (A=1, 2=2, ..., K=13). Valid window in [1,13].
  // Ace-high: positions 2..14 (2=2, ..., K=13, A=14). Valid window in [2,14].
  function tryFit(useAceHigh) {
    const idxs = naturals.map(c => {
      if (c.rank === 'A') return useAceHigh ? 14 : 1;
      const i = rankIndex(c.rank); // A=0,2=1,...,K=12
      return i + 1; // 2->2 ... K->13
    });
    const minBound = useAceHigh ? 2 : 1;
    const maxBound = useAceHigh ? 14 : 13;
    // Check no duplicates among naturals (you can't have two of same suit+rank in run)
    const sortedIdx = [...idxs].sort((a, b) => a - b);
    for (let i = 1; i < sortedIdx.length; i++) {
      if (sortedIdx[i] === sortedIdx[i - 1]) return null;
    }
    const min = sortedIdx[0];
    const max = sortedIdx[sortedIdx.length - 1];
    // Try every starting offset such that min..max fits in [start, start+cards.length-1].
    for (let start = max - cards.length + 1; start <= min; start++) {
      const end = start + cards.length - 1;
      if (start < minBound || end > maxBound) continue;
      const remaining = cards.length - naturals.length;
      const occupied = new Set(idxs);
      let free = 0;
      for (let p = start; p <= end; p++) if (!occupied.has(p)) free++;
      if (free === remaining) {
        return { start, end };
      }
    }
    return null;
  }

  const hasAce = naturals.some(c => c.rank === 'A');
  let fit = tryFit(false);
  if (!fit && hasAce) fit = tryFit(true);
  if (!fit) return { ok: false, reason: 'Cards do not form a valid run' };
  return { ok: true, kind: 'run', suit, start: fit.start, end: fit.end };
}

function validateMeld(kind, cards) {
  if (kind === 'trio') return validateTrio(cards);
  if (kind === 'run') return validateRun(cards);
  return { ok: false, reason: 'Unknown meld kind' };
}

// Validate the complete "going down" sets meet the contract
function validateLayDown(melds, contract) {
  if (!Array.isArray(melds)) return { ok: false, reason: 'melds must be array' };
  let trios = 0, runs = 0;
  for (const m of melds) {
    const v = validateMeld(m.kind, m.cards);
    if (!v.ok) return { ok: false, reason: `Invalid ${m.kind}: ${v.reason}` };
    if (v.kind === 'trio') trios++;
    else if (v.kind === 'run') runs++;
  }
  if (trios !== contract.trios || runs !== contract.runs) {
    return { ok: false, reason: `Contract requires ${contract.label}; got ${trios} trios and ${runs} runs` };
  }
  return { ok: true };
}

// Try to lay off a single card onto an existing meld.
// Returns the new array of cards (with the card inserted) or null if invalid.
function tryLayOff(meld, card) {
  if (meld.kind === 'trio') {
    const trial = [...meld.cards, card];
    const v = validateTrio(trial);
    return v.ok ? trial : null;
  }
  if (meld.kind === 'run') {
    // Try inserting at start or end (we keep cards in laid-down order)
    // For simplicity, allow appending to ends only.
    const tryEnd = [...meld.cards, card];
    if (validateRun(tryEnd).ok) return tryEnd;
    const tryStart = [card, ...meld.cards];
    if (validateRun(tryStart).ok) return tryStart;
    return null;
  }
  return null;
}

class Game {
  constructor(roomCode, hostId) {
    this.roomCode = roomCode;
    this.hostId = hostId;
    this.players = []; // { id, name, hand:[], laid:false, melds:[], score:0, scoresByHand:[], connected:true }
    this.handIndex = 0; // 0..6
    this.deck = [];
    this.discard = [];
    this.turnIdx = 0;
    this.phase = 'lobby'; // lobby | drawing | acting | between-rounds | finished
    this.lastAction = null;
    this.contract = CONTRACTS[0];
    this.startingDealer = 0;
  }

  publicState(forPlayerId) {
    return {
      roomCode: this.roomCode,
      hostId: this.hostId,
      phase: this.phase,
      handIndex: this.handIndex,
      contract: this.contract,
      turnIdx: this.turnIdx,
      currentPlayerId: this.players[this.turnIdx]?.id,
      deckCount: this.deck.length,
      discardTop: this.discard[this.discard.length - 1] || null,
      discardCount: this.discard.length,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        handCount: p.hand.length,
        // Show the actual hand only to the owning player
        hand: forPlayerId === p.id ? p.hand : undefined,
        laid: p.laid,
        melds: p.melds,
        score: p.score,
        scoresByHand: p.scoresByHand,
      })),
      lastAction: this.lastAction,
    };
  }

  addPlayer(id, name) {
    if (this.phase !== 'lobby') {
      // allow reconnection by id
      const existing = this.players.find(p => p.id === id);
      if (existing) { existing.connected = true; return existing; }
      // Allow rename-rejoin if name matches a disconnected slot
      const dropped = this.players.find(p => !p.connected && p.name === name);
      if (dropped) { dropped.id = id; dropped.connected = true; return dropped; }
      return null;
    }
    if (this.players.length >= 6) return null;
    const p = { id, name, hand: [], laid: false, melds: [], score: 0, scoresByHand: [], connected: true };
    this.players.push(p);
    return p;
  }

  removePlayer(id) {
    const p = this.players.find(p => p.id === id);
    if (!p) return;
    if (this.phase === 'lobby') {
      this.players = this.players.filter(p => p.id !== id);
      if (this.hostId === id && this.players[0]) this.hostId = this.players[0].id;
    } else {
      p.connected = false;
    }
  }

  startGame() {
    if (this.phase !== 'lobby') return { ok: false, reason: 'Game already started' };
    if (this.players.length < 2) return { ok: false, reason: 'Need at least 2 players' };
    this.handIndex = 0;
    this.startingDealer = 0;
    for (const p of this.players) {
      p.score = 0;
      p.scoresByHand = [];
    }
    this._startHand();
    return { ok: true };
  }

  _startHand() {
    this.contract = CONTRACTS[this.handIndex];
    // 2 decks for up to 4 players, 3 decks for 5-6 players
    const numDecks = this.players.length >= 5 ? 3 : 2;
    this.deck = shuffle(buildDeck(numDecks));
    this.discard = [];
    for (const p of this.players) {
      p.hand = [];
      p.laid = false;
      p.melds = [];
    }
    // Deal
    for (let i = 0; i < this.contract.deal; i++) {
      for (const p of this.players) p.hand.push(this.deck.pop());
    }
    // Sort each player's hand for usability
    for (const p of this.players) p.hand = sortHand(p.hand);
    // Flip top discard
    this.discard.push(this.deck.pop());
    // First to act is left of dealer; dealer rotates each hand
    this.turnIdx = (this.startingDealer + 1) % this.players.length;
    this.phase = 'drawing';
    this.lastAction = { kind: 'hand-start', handIndex: this.handIndex, contract: this.contract };
  }

  _nextTurn() {
    this.turnIdx = (this.turnIdx + 1) % this.players.length;
    // Skip disconnected players? For simplicity, no — they auto-discard handled later.
    this.phase = 'drawing';
  }

  drawFromDeck(playerId) {
    if (this.phase !== 'drawing') return { ok: false, reason: 'Not in drawing phase' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (this.deck.length === 0) {
      // Reshuffle discard except top into deck
      if (this.discard.length <= 1) return { ok: false, reason: 'No cards left to draw' };
      const top = this.discard.pop();
      this.deck = shuffle(this.discard);
      this.discard = [top];
    }
    const card = this.deck.pop();
    cur.hand.push(card);
    cur.hand = sortHand(cur.hand);
    this.phase = 'acting';
    this.lastAction = { kind: 'draw-deck', playerId };
    return { ok: true };
  }

  drawFromDiscard(playerId) {
    if (this.phase !== 'drawing') return { ok: false, reason: 'Not in drawing phase' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (this.discard.length === 0) return { ok: false, reason: 'Discard pile empty' };
    const card = this.discard.pop();
    cur.hand.push(card);
    cur.hand = sortHand(cur.hand);
    this.phase = 'acting';
    this.lastAction = { kind: 'draw-discard', playerId, card };
    return { ok: true };
  }

  // melds is array of { kind:'trio'|'run', cardIds:[...] }
  layDown(playerId, melds) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (cur.laid) return { ok: false, reason: 'Already laid down this hand' };
    // Resolve cardIds from hand
    const handById = new Map(cur.hand.map(c => [c.id, c]));
    const used = new Set();
    const resolved = [];
    for (const m of melds) {
      const cards = [];
      for (const id of m.cardIds) {
        if (used.has(id)) return { ok: false, reason: 'Duplicate card in melds' };
        const c = handById.get(id);
        if (!c) return { ok: false, reason: 'Card not in hand' };
        used.add(id);
        cards.push(c);
      }
      resolved.push({ kind: m.kind, cards });
    }
    const v = validateLayDown(resolved, this.contract);
    if (!v.ok) return v;
    // Commit
    cur.melds = resolved;
    cur.laid = true;
    cur.hand = cur.hand.filter(c => !used.has(c.id));
    this.lastAction = { kind: 'lay-down', playerId };
    // Check if went out (no cards left). They still must discard? In most variants you must end with a discard, so this triggers going out only after discard.
    return { ok: true };
  }

  // Lay off a single card from your hand onto an existing meld
  layOff(playerId, cardId, targetPlayerId, meldIndex) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (!cur.laid) return { ok: false, reason: 'You must go down first' };
    const target = this.players.find(p => p.id === targetPlayerId);
    if (!target || !target.laid) return { ok: false, reason: 'Target has not gone down' };
    const meld = target.melds[meldIndex];
    if (!meld) return { ok: false, reason: 'No such meld' };
    const card = cur.hand.find(c => c.id === cardId);
    if (!card) return { ok: false, reason: 'Card not in hand' };
    const newCards = tryLayOff(meld, card);
    if (!newCards) return { ok: false, reason: 'Card cannot be laid off there' };
    meld.cards = newCards;
    cur.hand = cur.hand.filter(c => c.id !== cardId);
    this.lastAction = { kind: 'lay-off', playerId, targetPlayerId, meldIndex };
    return { ok: true };
  }

  discardCard(playerId, cardId) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    const card = cur.hand.find(c => c.id === cardId);
    if (!card) return { ok: false, reason: 'Card not in hand' };
    cur.hand = cur.hand.filter(c => c.id !== cardId);
    this.discard.push(card);
    this.lastAction = { kind: 'discard', playerId, card };
    // Check for going out
    if (cur.laid && cur.hand.length === 0) {
      this._endHand(cur.id);
      return { ok: true, wentOut: true };
    }
    this._nextTurn();
    return { ok: true };
  }

  _endHand(winnerId) {
    // Score remaining cards in everyone's hand
    for (const p of this.players) {
      const points = p.hand.reduce((s, c) => s + cardPoints(c), 0);
      p.scoresByHand.push(points);
      p.score += points;
    }
    this.lastAction = { kind: 'hand-end', winnerId, handIndex: this.handIndex };
    this.handIndex++;
    if (this.handIndex >= CONTRACTS.length) {
      this.phase = 'finished';
    } else {
      this.phase = 'between-rounds';
      this.contract = CONTRACTS[this.handIndex]; // preview next contract
      this.startingDealer = (this.startingDealer + 1) % this.players.length;
    }
  }

  nextHand(playerId) {
    if (this.phase !== 'between-rounds') return { ok: false, reason: 'Not between rounds' };
    if (playerId !== this.hostId) return { ok: false, reason: 'Only host can advance' };
    this._startHand();
    return { ok: true };
  }
}

// Sort hand: jokers first, then by suit, then by rank
function sortHand(hand) {
  const suitOrder = { S: 0, H: 1, D: 2, C: 3 };
  return [...hand].sort((a, b) => {
    if (a.joker && !b.joker) return -1;
    if (!a.joker && b.joker) return 1;
    if (a.joker && b.joker) return 0;
    if (a.suit !== b.suit) return suitOrder[a.suit] - suitOrder[b.suit];
    return rankIndex(a.rank) - rankIndex(b.rank);
  });
}

module.exports = {
  Game,
  CONTRACTS,
  validateTrio,
  validateRun,
  validateMeld,
  validateLayDown,
  buildDeck,
  shuffle,
  cardPoints,
  sortHand,
};
