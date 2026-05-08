// game.js — Continental card game logic (v2, official Fournier rules)
// Rules implemented:
//   7 hands. Each hand has a contract that must be met to "bajarse" (go down):
//     1 (TT)   2 trios          deal  7
//     2 (TE)   1 trio + 1 run   deal  8
//     3 (EE)   2 runs           deal  9
//     4 (TTT)  3 trios          deal 10
//     5 (TET)  2 trios + 1 run  deal 11
//     6 (ETE)  1 trio + 2 runs  deal 12
//     7 (EEE)  3 runs           deal 13
//   Trio  = 3+ cards of the same rank (suits don't matter)
//   Run   = 4+ consecutive cards of the same suit
//   Decks = ceil(numPlayers / 2), minimum 1. Jokers = 3 per deck.
//   Jokers are wild. A run cannot have two consecutive jokers. A run cannot
//   wrap around the Ace (Q-K-A is fine, K-A-2 is not).
//   A player can swap a real card from their hand for a joker that's used
//   in any laid-down run, provided their card actually fits the slot. The
//   joker comes into the hand and can be reused.
//   On your turn: draw 1 (deck or top of discard) → optionally lay down
//   → optionally lay off cards onto melds → discard 1 to end turn.
//   "Robar de contra": after the current player discards, other players
//   (in turn order) can take that discard out of turn within a timer.
//   They get a penalty card from the deck. Doesn't change whose turn is
//   next (turn still passes to the original next player).
//   Hand ends when a player goes out (empties their hand by discarding
//   their last card, or laying off the last card and "closing").
//   If the player went DOWN and CLOSED on the SAME turn -> -10 points.
//   If they went down on an earlier turn -> 0 points.
//   Other players score remaining cards: 2-9 = face value (5 default),
//   10/J/Q/K = 10, Ace = 20, Joker = 50.

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const CONTRACTS = [
  { hand: 1, deal: 7,  trios: 2, runs: 0, code: 'TT',  label: '2 trios' },
  { hand: 2, deal: 8,  trios: 1, runs: 1, code: 'TE',  label: '1 trio + 1 run' },
  { hand: 3, deal: 9,  trios: 0, runs: 2, code: 'EE',  label: '2 runs' },
  { hand: 4, deal: 10, trios: 3, runs: 0, code: 'TTT', label: '3 trios' },
  { hand: 5, deal: 11, trios: 2, runs: 1, code: 'TET', label: '2 trios + 1 run' },
  { hand: 6, deal: 12, trios: 1, runs: 2, code: 'ETE', label: '1 trio + 2 runs' },
  { hand: 7, deal: 13, trios: 0, runs: 3, code: 'EEE', label: '3 runs' },
];

function cardId(deck, suit, rank) { return `${deck}-${suit}${rank}`; }

function buildDeck(numDecks = 2, jokersPerDeck = 3) {
  const cards = [];
  for (let d = 0; d < numDecks; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) {
        cards.push({ id: cardId(d, s, r), suit: s, rank: r, joker: false });
      }
    }
    for (let j = 0; j < jokersPerDeck; j++) {
      cards.push({ id: `${d}-J${j}`, suit: null, rank: null, joker: true });
    }
  }
  return cards;
}

function decksForPlayers(n) {
  return Math.max(1, Math.ceil(n / 2));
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

// ---- Validation -------------------------------------------------------

function validateTrio(cards) {
  if (!cards || cards.length < 3) return { ok: false, reason: 'Trio needs 3+ cards' };
  const naturals = cards.filter(c => !c.joker);
  const jokers = cards.length - naturals.length;
  if (naturals.length === 0) {
    // Per official rules, a trio of all jokers is allowed; the first non-joker
    // added later determines its rank. We allow it.
    return { ok: true, kind: 'trio', rank: null };
  }
  const rank = naturals[0].rank;
  if (!naturals.every(c => c.rank === rank)) return { ok: false, reason: 'Trio cards must share rank' };
  // Cap jokers to keep play reasonable (no more jokers than naturals)
  if (jokers > naturals.length) return { ok: false, reason: 'Too many jokers in trio' };
  return { ok: true, kind: 'trio', rank };
}

// Returns { ok, kind:'run', suit, start, end, layout: [{type:'natural'|'joker', cardId, position}] }
// where positions are 1..14 (Ace-low: A=1; Ace-high: A=14).
function validateRun(cards) {
  if (!cards || cards.length < 4) return { ok: false, reason: 'Run needs 4+ cards' };
  const naturals = cards.filter(c => !c.joker);
  const jokerCards = cards.filter(c => c.joker);
  if (naturals.length === 0) return { ok: false, reason: 'Run must have at least one natural' };
  const suit = naturals[0].suit;
  if (!naturals.every(c => c.suit === suit)) return { ok: false, reason: 'Run must be one suit' };

  function tryFit(useAceHigh) {
    const idxs = naturals.map(c => {
      if (c.rank === 'A') return useAceHigh ? 14 : 1;
      return rankIndex(c.rank) + 1; // 2->2 ... K->13
    });
    const minBound = useAceHigh ? 2 : 1;
    const maxBound = useAceHigh ? 14 : 13;
    const sortedIdx = [...idxs].sort((a, b) => a - b);
    for (let i = 1; i < sortedIdx.length; i++) {
      if (sortedIdx[i] === sortedIdx[i - 1]) return null; // duplicate naturals
    }
    const min = sortedIdx[0];
    const max = sortedIdx[sortedIdx.length - 1];
    for (let start = max - cards.length + 1; start <= min; start++) {
      const end = start + cards.length - 1;
      if (start < minBound || end > maxBound) continue;
      const remaining = cards.length - naturals.length;
      const occupied = new Set(idxs);
      let free = 0;
      const freePositions = [];
      for (let p = start; p <= end; p++) {
        if (!occupied.has(p)) { free++; freePositions.push(p); }
      }
      if (free !== remaining) continue;
      // Check: no two consecutive jokers (no two free positions in a row)
      let twoConsecutive = false;
      for (let p = start; p < end; p++) {
        if (!occupied.has(p) && !occupied.has(p + 1)) { twoConsecutive = true; break; }
      }
      if (twoConsecutive) continue;
      // Build layout (naturals at their positions, jokers fill freePositions in order)
      const naturalByPos = new Map();
      for (let i = 0; i < naturals.length; i++) naturalByPos.set(idxs[i], naturals[i]);
      const layout = [];
      let jIdx = 0;
      for (let p = start; p <= end; p++) {
        if (naturalByPos.has(p)) {
          layout.push({ type: 'natural', cardId: naturalByPos.get(p).id, position: p });
        } else {
          layout.push({ type: 'joker', cardId: jokerCards[jIdx].id, position: p });
          jIdx++;
        }
      }
      return { start, end, layout, useAceHigh };
    }
    return null;
  }

  const hasAce = naturals.some(c => c.rank === 'A');
  let fit = tryFit(false);
  if (!fit && hasAce) fit = tryFit(true);
  if (!fit) return { ok: false, reason: 'Cards do not form a valid run' };
  return { ok: true, kind: 'run', suit, start: fit.start, end: fit.end, layout: fit.layout, useAceHigh: fit.useAceHigh };
}

function validateMeld(kind, cards) {
  if (kind === 'trio') return validateTrio(cards);
  if (kind === 'run') return validateRun(cards);
  return { ok: false, reason: 'Unknown meld kind' };
}

function validateLayDown(melds, contract) {
  if (!Array.isArray(melds)) return { ok: false, reason: 'Melds must be array' };
  let trios = 0, runs = 0;
  for (const m of melds) {
    const v = validateMeld(m.kind, m.cards);
    if (!v.ok) return { ok: false, reason: `Invalid ${m.kind}: ${v.reason}` };
    if (v.kind === 'trio') trios++;
    else if (v.kind === 'run') runs++;
  }
  if (trios !== contract.trios || runs !== contract.runs) {
    return { ok: false, reason: `Contract requires ${contract.label}; got ${trios} trios, ${runs} runs` };
  }
  return { ok: true };
}

// Try to lay off a single card onto an existing meld. Returns new cards array
// with the card inserted (revalidated), or null.
function tryLayOff(meld, card) {
  if (meld.kind === 'trio') {
    const trial = [...meld.cards, card];
    const v = validateTrio(trial);
    return v.ok ? trial : null;
  }
  if (meld.kind === 'run') {
    const tryEnd = [...meld.cards, card];
    if (validateRun(tryEnd).ok) return tryEnd;
    const tryStart = [card, ...meld.cards];
    if (validateRun(tryStart).ok) return tryStart;
    return null;
  }
  return null;
}

// Find which natural-card position(s) a player's hand card can swap with a joker
// in the given laid-down run. Returns { jokerCardId, replacement: card } or null.
function findJokerSwap(meld, handCard) {
  if (meld.kind !== 'run' || handCard.joker) return null;
  const v = validateRun(meld.cards);
  if (!v.ok) return null;
  // The hand card must be the same suit as the run
  if (handCard.suit !== v.suit) return null;
  // Find joker positions in the layout
  for (const slot of v.layout) {
    if (slot.type !== 'joker') continue;
    // What rank does this joker represent?
    let pos = slot.position; // 1..14
    let rank = null;
    if (pos === 1) rank = 'A';
    else if (pos === 14) rank = 'A';
    else rank = RANKS[pos - 1]; // 2->'2'... 13->'K'
    if (handCard.rank !== rank) continue;
    return { jokerCardId: slot.cardId, replacement: handCard };
  }
  return null;
}

// Hint: try to find a valid lay-down using the player's current hand.
// Returns null if no valid combination found, or the melds chosen.
function findLayDown(hand, contract) {
  // Backtracking: try to assemble contract.trios trios and contract.runs runs.
  // For tractability, keep it simple with greedy enumeration.
  const cards = hand.slice();
  // Helper enumerations
  function* triosFromCards(cs) {
    // Group by rank, pair with jokers
    const byRank = {};
    const jokers = [];
    for (const c of cs) {
      if (c.joker) jokers.push(c);
      else { byRank[c.rank] = byRank[c.rank] || []; byRank[c.rank].push(c); }
    }
    const ranks = Object.keys(byRank);
    for (const r of ranks) {
      const nat = byRank[r];
      // 0,1,2 jokers + the rest naturals to make 3+ ; we pick exactly 3 here for hints
      for (let nJ = 0; nJ <= Math.min(jokers.length, 2); nJ++) {
        const need = 3 - nJ;
        if (nat.length < need) continue;
        // pick the first `need` naturals + first nJ jokers
        const pick = [...nat.slice(0, need), ...jokers.slice(0, nJ)];
        if (validateTrio(pick).ok) yield pick;
      }
    }
  }
  function* runsFromCards(cs) {
    // Group by suit; sort by rank index; try sliding windows of length 4
    const bySuit = { S: [], H: [], D: [], C: [] };
    const jokers = [];
    for (const c of cs) {
      if (c.joker) jokers.push(c);
      else bySuit[c.suit].push(c);
    }
    for (const s of SUITS) {
      const arr = bySuit[s].slice().sort((a, b) => rankIndex(a.rank) - rankIndex(b.rank));
      // Enumerate quadruples (and quintuples) — keep tractable
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          for (let k = j + 1; k < arr.length; k++) {
            for (let l = k + 1; l < arr.length; l++) {
              const pick = [arr[i], arr[j], arr[k], arr[l]];
              if (validateRun(pick).ok) yield pick;
            }
          }
        }
      }
      // With one joker
      if (jokers.length >= 1) {
        for (let i = 0; i < arr.length; i++) {
          for (let j = i + 1; j < arr.length; j++) {
            for (let k = j + 1; k < arr.length; k++) {
              const pick = [arr[i], arr[j], arr[k], jokers[0]];
              if (validateRun(pick).ok) yield pick;
            }
          }
        }
      }
      if (jokers.length >= 2) {
        for (let i = 0; i < arr.length; i++) {
          for (let j = i + 1; j < arr.length; j++) {
            const pick = [arr[i], arr[j], jokers[0], jokers[1]];
            if (validateRun(pick).ok) yield pick;
          }
        }
      }
    }
  }

  function attempt(remainingCards, triosLeft, runsLeft, melds) {
    if (triosLeft === 0 && runsLeft === 0) return melds;
    if (triosLeft > 0) {
      for (const t of triosFromCards(remainingCards)) {
        const ids = new Set(t.map(c => c.id));
        const next = remainingCards.filter(c => !ids.has(c.id));
        const r = attempt(next, triosLeft - 1, runsLeft, [...melds, { kind: 'trio', cards: t }]);
        if (r) return r;
      }
      return null;
    }
    if (runsLeft > 0) {
      for (const ru of runsFromCards(remainingCards)) {
        const ids = new Set(ru.map(c => c.id));
        const next = remainingCards.filter(c => !ids.has(c.id));
        const r = attempt(next, triosLeft, runsLeft - 1, [...melds, { kind: 'run', cards: ru }]);
        if (r) return r;
      }
      return null;
    }
    return null;
  }

  return attempt(cards, contract.trios, contract.runs, []);
}

// ---- Game class -------------------------------------------------------

class Game {
  constructor(roomCode, hostId) {
    this.roomCode = roomCode;
    this.hostId = hostId;
    this.players = []; // { id,name,hand[],laid,laidThisTurn,melds[],score,scoresByHand[],connected }
    this.handIndex = 0;
    this.deck = [];
    this.discard = [];
    this.turnIdx = 0;
    this.phase = 'lobby'; // lobby | drawing | acting | contra-window | between-rounds | finished
    this.lastAction = null;
    this.contract = CONTRACTS[0];
    this.startingDealer = 0;
    this.settings = {
      hints: false,
      contraEnabled: true,
      contraSeconds: 5,
      handRows: 1, // client preference; stored for new players default
      language: 'es',
    };
    this.contraWindow = null; // { discardCardId, expiresAt, requesters:Set, byPlayerId }
  }

  publicState(forPlayerId) {
    const me = this.players.find(p => p.id === forPlayerId);
    let hint = null;
    if (this.settings.hints && me && !me.laid && this.phase !== 'lobby' && this.phase !== 'finished' && this.phase !== 'between-rounds') {
      const found = findLayDown(me.hand || [], this.contract);
      hint = found ? { canLayDown: true, melds: found.map(m => ({ kind: m.kind, cardIds: m.cards.map(c => c.id) })) } : { canLayDown: false };
    }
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
      settings: this.settings,
      contraWindow: this.contraWindow ? {
        discardCardId: this.contraWindow.discardCardId,
        byPlayerId: this.contraWindow.byPlayerId,
        expiresAt: this.contraWindow.expiresAt,
        requesters: [...this.contraWindow.requesters],
      } : null,
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        connected: p.connected,
        handCount: p.hand.length,
        hand: forPlayerId === p.id ? p.hand : undefined,
        laid: p.laid,
        melds: p.melds,
        score: p.score,
        scoresByHand: p.scoresByHand,
      })),
      lastAction: this.lastAction,
      hint,
    };
  }

  addPlayer(id, name) {
    if (this.phase !== 'lobby') {
      const existing = this.players.find(p => p.id === id);
      if (existing) { existing.connected = true; return existing; }
      const dropped = this.players.find(p => !p.connected && p.name === name);
      if (dropped) { dropped.id = id; dropped.connected = true; return dropped; }
      return null;
    }
    if (this.players.length >= 6) return null;
    const p = { id, name, hand: [], laid: false, laidThisTurn: false, melds: [], score: 0, scoresByHand: [], connected: true };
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

  updateSettings(playerId, partial) {
    if (this.phase !== 'lobby') return { ok: false, reason: 'Only in lobby' };
    if (playerId !== this.hostId) return { ok: false, reason: 'Only host can change settings' };
    const allowed = ['hints', 'contraEnabled', 'contraSeconds', 'language'];
    for (const k of allowed) {
      if (k in partial) this.settings[k] = partial[k];
    }
    return { ok: true };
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
    const numDecks = decksForPlayers(this.players.length);
    this.deck = shuffle(buildDeck(numDecks, 3)); // 3 jokers per deck per official rules
    this.discard = [];
    for (const p of this.players) {
      p.hand = [];
      p.laid = false;
      p.laidThisTurn = false;
      p.melds = [];
    }
    for (let i = 0; i < this.contract.deal; i++) {
      for (const p of this.players) p.hand.push(this.deck.pop());
    }
    for (const p of this.players) p.hand = sortHand(p.hand);
    // First discard (per rules, can be a joker — host may add the variant later)
    this.discard.push(this.deck.pop());
    this.turnIdx = (this.startingDealer + 1) % this.players.length;
    this.phase = 'drawing';
    this.contraWindow = null;
    this.lastAction = { kind: 'hand-start', handIndex: this.handIndex, contract: this.contract };
  }

  _nextTurn() {
    this.turnIdx = (this.turnIdx + 1) % this.players.length;
    // Reset laidThisTurn for the player who's about to play
    const next = this.players[this.turnIdx];
    if (next) next.laidThisTurn = false;
    this.phase = 'drawing';
  }

  drawFromDeck(playerId) {
    if (this.phase !== 'drawing') return { ok: false, reason: 'Not in drawing phase' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (this.deck.length === 0) {
      if (this.discard.length <= 1) return { ok: false, reason: 'No cards left' };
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
    if (this.discard.length === 0) return { ok: false, reason: 'Discard empty' };
    const card = this.discard.pop();
    cur.hand.push(card);
    cur.hand = sortHand(cur.hand);
    this.phase = 'acting';
    this.lastAction = { kind: 'draw-discard', playerId, card };
    return { ok: true };
  }

  layDown(playerId, melds) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (cur.laid) return { ok: false, reason: 'Already laid down' };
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
    cur.melds = resolved;
    cur.laid = true;
    cur.laidThisTurn = true;
    cur.hand = cur.hand.filter(c => !used.has(c.id));
    this.lastAction = { kind: 'lay-down', playerId };
    return { ok: true };
  }

  layOff(playerId, cardId, targetPlayerId, meldIndex) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (!cur.laid) return { ok: false, reason: 'You must lay down first' };
    const target = this.players.find(p => p.id === targetPlayerId);
    if (!target || !target.laid) return { ok: false, reason: 'Target not laid down' };
    const meld = target.melds[meldIndex];
    if (!meld) return { ok: false, reason: 'No such meld' };
    const card = cur.hand.find(c => c.id === cardId);
    if (!card) return { ok: false, reason: 'Card not in hand' };
    const newCards = tryLayOff(meld, card);
    if (!newCards) return { ok: false, reason: 'Card cannot be laid off there' };
    meld.cards = newCards;
    cur.hand = cur.hand.filter(c => c.id !== cardId);
    this.lastAction = { kind: 'lay-off', playerId, targetPlayerId, meldIndex };
    // Closing without discarding: if hand is empty and player is laid, end hand.
    if (cur.laid && cur.hand.length === 0) {
      this._endHand(cur.id, /*closedNoDiscard*/ true);
      return { ok: true, wentOut: true };
    }
    return { ok: true };
  }

  // Swap a real card in hand for a joker present in any laid-down run.
  swapJoker(playerId, handCardId, targetPlayerId, meldIndex) {
    if (this.phase !== 'acting') return { ok: false, reason: 'You must draw first' };
    const cur = this.players[this.turnIdx];
    if (cur.id !== playerId) return { ok: false, reason: 'Not your turn' };
    if (!cur.laid) return { ok: false, reason: 'You must lay down first' };
    const target = this.players.find(p => p.id === targetPlayerId);
    if (!target || !target.laid) return { ok: false, reason: 'Target not laid down' };
    const meld = target.melds[meldIndex];
    if (!meld || meld.kind !== 'run') return { ok: false, reason: 'Joker swap only on runs' };
    const handCard = cur.hand.find(c => c.id === handCardId);
    if (!handCard) return { ok: false, reason: 'Card not in hand' };
    const swap = findJokerSwap(meld, handCard);
    if (!swap) return { ok: false, reason: 'Card does not match any joker slot' };
    // Replace joker with hand card in the meld; joker goes to player's hand
    const jokerCard = meld.cards.find(c => c.id === swap.jokerCardId);
    meld.cards = meld.cards.map(c => c.id === swap.jokerCardId ? handCard : c);
    cur.hand = cur.hand.filter(c => c.id !== handCardId);
    cur.hand.push(jokerCard);
    cur.hand = sortHand(cur.hand);
    this.lastAction = { kind: 'joker-swap', playerId, targetPlayerId, meldIndex };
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
    // If laid and hand empty -> went out (closed by discarding last card)
    if (cur.laid && cur.hand.length === 0) {
      this._endHand(cur.id, /*closedNoDiscard*/ false);
      return { ok: true, wentOut: true };
    }
    // Otherwise: open contra window if enabled, else next turn
    if (this.settings.contraEnabled && this.players.length > 1) {
      this.phase = 'contra-window';
      this.contraWindow = {
        discardCardId: card.id,
        byPlayerId: cur.id,
        expiresAt: Date.now() + (this.settings.contraSeconds || 5) * 1000,
        requesters: new Set(),
      };
      return { ok: true, contraOpened: true };
    } else {
      this._nextTurn();
      return { ok: true };
    }
  }

  // A player (not necessarily current) requests to take the discard out of turn.
  requestContra(playerId) {
    if (this.phase !== 'contra-window' || !this.contraWindow) return { ok: false, reason: 'No contra window open' };
    if (Date.now() > this.contraWindow.expiresAt) return { ok: false, reason: 'Contra window expired' };
    if (playerId === this.contraWindow.byPlayerId) {
      // The discarder can also "rob de contra" per official rules. Allowed.
    }
    const p = this.players.find(p => p.id === playerId);
    if (!p) return { ok: false, reason: 'Not a player' };
    // Don't allow current player (they just discarded normally; they'd just be re-drawing)
    // Per rules, it IS allowed but is unusual; we still allow it.
    this.contraWindow.requesters.add(playerId);
    return { ok: true };
  }

  // Resolve the contra window: pick the requester whose turn comes first AFTER the discarder.
  resolveContra() {
    if (this.phase !== 'contra-window' || !this.contraWindow) return { ok: false };
    const cw = this.contraWindow;
    const requesters = [...cw.requesters];
    if (requesters.length > 0) {
      const byIdx = this.players.findIndex(p => p.id === cw.byPlayerId);
      // Find requester with the smallest distance forward from byIdx
      let best = null;
      let bestDist = Infinity;
      for (const rid of requesters) {
        const ridIdx = this.players.findIndex(p => p.id === rid);
        if (ridIdx < 0) continue;
        let dist = (ridIdx - byIdx + this.players.length) % this.players.length;
        if (dist === 0) dist = this.players.length; // discarder themselves last priority
        if (dist < bestDist) { bestDist = dist; best = rid; }
      }
      if (best) {
        const robber = this.players.find(p => p.id === best);
        // Take the discard
        const idx = this.discard.length - 1;
        const card = this.discard[idx];
        if (card && card.id === cw.discardCardId) {
          this.discard.pop();
          robber.hand.push(card);
          // Penalty card from deck
          if (this.deck.length === 0 && this.discard.length > 1) {
            const top = this.discard.pop();
            this.deck = shuffle(this.discard);
            this.discard = [top];
          }
          if (this.deck.length > 0) {
            robber.hand.push(this.deck.pop());
          }
          robber.hand = sortHand(robber.hand);
          this.lastAction = { kind: 'contra-taken', playerId: best, card };
        }
      }
    }
    this.contraWindow = null;
    this._nextTurn();
    return { ok: true };
  }

  _endHand(winnerId, closedNoDiscard) {
    const winner = this.players.find(p => p.id === winnerId);
    for (const p of this.players) {
      if (p.id === winnerId) {
        // -10 if went down + closed in same turn
        const bonus = p.laidThisTurn ? -10 : 0;
        p.scoresByHand.push(bonus);
        p.score += bonus;
      } else {
        const points = p.hand.reduce((s, c) => s + cardPoints(c), 0);
        p.scoresByHand.push(points);
        p.score += points;
      }
    }
    this.lastAction = { kind: 'hand-end', winnerId, handIndex: this.handIndex, closedNoDiscard, bonus: winner?.laidThisTurn };
    this.handIndex++;
    if (this.handIndex >= CONTRACTS.length) {
      this.phase = 'finished';
    } else {
      this.phase = 'between-rounds';
      this.contract = CONTRACTS[this.handIndex];
      this.startingDealer = (this.startingDealer + 1) % this.players.length;
    }
    this.contraWindow = null;
  }

  nextHand(playerId) {
    if (this.phase !== 'between-rounds') return { ok: false, reason: 'Not between rounds' };
    if (playerId !== this.hostId) return { ok: false, reason: 'Only host can advance' };
    this._startHand();
    return { ok: true };
  }
}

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
  decksForPlayers,
  shuffle,
  cardPoints,
  sortHand,
  findJokerSwap,
  findLayDown,
};
