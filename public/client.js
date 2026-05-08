// client.js — UI + socket glue
const socket = io();
let state = null;
let myId = null;
let selectedIds = new Set();
let layingDown = false;
let pendingMelds = []; // [{ kind: 'trio'|'run', cardIds: [] }]

// ---- Helpers -----------------------------------------------------------
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return Array.from(document.querySelectorAll(sel)); }
function showScreen(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#' + id).classList.add('active');
}
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function findCardInHand(cardId) {
  if (!state) return null;
  const me = state.players.find(p => p.id === myId);
  if (!me || !me.hand) return null;
  return me.hand.find(c => c.id === cardId) || null;
}

function setError(msg, target = '#start-error') {
  const el = $(target);
  if (el) el.textContent = msg || '';
}

// ---- Start / Lobby -----------------------------------------------------
$('#btn-create').addEventListener('click', () => {
  const name = $('#name-input').value.trim();
  if (!name) return setError('Enter your name first');
  socket.emit('create-room', { name }, (r) => {
    if (!r.ok) return setError(r.reason);
    sessionStorage.setItem('cont-name', name);
  });
});

$('#btn-join').addEventListener('click', () => {
  const name = $('#name-input').value.trim();
  const code = $('#code-input').value.trim().toUpperCase();
  if (!name) return setError('Enter your name first');
  if (!code) return setError('Enter a room code');
  socket.emit('join-room', { name, code }, (r) => {
    if (!r.ok) return setError(r.reason);
    sessionStorage.setItem('cont-name', name);
  });
});

// Restore name from session
$('#name-input').value = sessionStorage.getItem('cont-name') || '';

// Auto-fill code from URL hash like #ABCD
if (location.hash && /^#[A-Z0-9]{4}$/.test(location.hash)) {
  $('#code-input').value = location.hash.slice(1);
}

$('#btn-start').addEventListener('click', () => {
  socket.emit('start-game', {}, (r) => {
    if (!r.ok) alert(r.reason);
  });
});

$('#btn-leave-lobby').addEventListener('click', () => location.reload());
$('#btn-leave').addEventListener('click', () => location.reload());

$('#btn-rules').addEventListener('click', () => show($('#modal-rules')));
$('#btn-close-rules').addEventListener('click', () => hide($('#modal-rules')));

$('#btn-scores').addEventListener('click', () => {
  renderScores(false);
  show($('#modal-scores'));
});
$('#btn-close-scores').addEventListener('click', () => hide($('#modal-scores')));
$('#btn-next-hand').addEventListener('click', () => {
  socket.emit('next-hand', {}, (r) => { if (!r.ok) alert(r.reason); });
});

// ---- Chat --------------------------------------------------------------
$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('#chat-input').value;
  if (!text.trim()) return;
  socket.emit('chat', { text });
  $('#chat-input').value = '';
});

socket.on('chat', ({ name, text }) => {
  const log = $('#chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<span class="who">${escapeHtml(name)}:</span><span>${escapeHtml(text)}</span>`;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function chatSystem(text) {
  const log = $('#chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg system';
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

// ---- Socket state ------------------------------------------------------
socket.on('connect', () => {
  myId = socket.id;
  showScreen('screen-start');
});

let lastPhase = null;
let lastHand = -1;
let lastTurnIdx = null;
let lastLastActionKey = null;

socket.on('state', (s) => {
  state = s;
  myId = socket.id;

  if (s.phase === 'lobby') {
    showScreen('screen-lobby');
    renderLobby();
  } else {
    showScreen('screen-game');
    renderGame();

    // Notifications via chat-system on transitions
    if (lastPhase !== s.phase || lastHand !== s.handIndex) {
      if (s.phase === 'drawing' && lastHand !== s.handIndex) {
        chatSystem(`Hand ${s.handIndex + 1} started — contract: ${s.contract.label}`);
      }
    }
    if (s.phase === 'between-rounds' && lastPhase !== 'between-rounds') {
      renderScores(true);
      show($('#modal-scores'));
    }
    if (s.phase === 'finished' && lastPhase !== 'finished') {
      renderScores(true);
      show($('#modal-scores'));
    }
    // Action notifications
    if (s.lastAction) {
      const key = JSON.stringify(s.lastAction);
      if (key !== lastLastActionKey) {
        lastLastActionKey = key;
        notifyAction(s.lastAction);
      }
    }
    lastPhase = s.phase;
    lastHand = s.handIndex;
    lastTurnIdx = s.turnIdx;
  }
});

function notifyAction(a) {
  const players = state.players;
  const nameOf = id => (players.find(p => p.id === id) || {}).name || '?';
  switch (a.kind) {
    case 'draw-deck': chatSystem(`${nameOf(a.playerId)} drew from the deck.`); break;
    case 'draw-discard': chatSystem(`${nameOf(a.playerId)} took the top discard.`); break;
    case 'lay-down': chatSystem(`${nameOf(a.playerId)} went down!`); break;
    case 'lay-off': chatSystem(`${nameOf(a.playerId)} laid off a card on ${nameOf(a.targetPlayerId)}'s meld.`); break;
    case 'discard': /* shown visually */ break;
    case 'hand-start': /* shown above */ break;
    case 'hand-end': chatSystem(`Hand over — ${nameOf(a.winnerId)} went out.`); break;
  }
}

socket.on('connect_error', () => setError('Could not connect to server'));

// ---- Lobby -------------------------------------------------------------
function renderLobby() {
  $('#lobby-code').textContent = state.roomCode;
  const url = location.origin + '/#' + state.roomCode;
  $('#share-url').textContent = url;
  const ul = $('#lobby-players');
  ul.innerHTML = '';
  state.players.forEach((p, i) => {
    const li = document.createElement('li');
    li.textContent = p.name + (p.id === myId ? ' (you)' : '');
    if (p.id === state.hostId) li.classList.add('host');
    ul.appendChild(li);
  });
  const isHost = state.hostId === myId;
  const enough = state.players.length >= 2;
  $('#btn-start').disabled = !(isHost && enough);
}

// ---- Game --------------------------------------------------------------
function renderGame() {
  $('#game-code').textContent = state.roomCode;
  $('#hand-num').textContent = (state.handIndex || 0) + 1;
  $('#contract-label').textContent = state.contract ? state.contract.label : '';

  renderOpponents();
  renderPiles();
  renderMelds();
  renderMyArea();
  renderTurnBanner();
}

function renderTurnBanner() {
  const banner = $('#turn-banner');
  const cur = state.players[state.turnIdx];
  if (!cur) { banner.textContent = ''; return; }
  if (cur.id === myId) {
    banner.classList.add('my-turn');
    if (state.phase === 'drawing') banner.textContent = 'Your turn — draw a card';
    else if (state.phase === 'acting') banner.textContent = 'Your turn — go down / lay off / discard';
    else banner.textContent = `Your turn`;
  } else {
    banner.classList.remove('my-turn');
    banner.textContent = `Waiting for ${cur.name}…`;
  }
}

function renderOpponents() {
  const c = $('#opponents');
  c.innerHTML = '';
  state.players.forEach(p => {
    if (p.id === myId) return;
    const div = document.createElement('div');
    div.className = 'opponent';
    if (state.players[state.turnIdx]?.id === p.id) div.classList.add('current-turn');
    div.innerHTML = `
      <div class="opp-name">${escapeHtml(p.name)}${p.connected ? '' : ' (offline)'}</div>
      <div class="opp-meta">${p.handCount} cards · ${p.score} pts${p.laid ? ' · 🏁 down' : ''}</div>
    `;
    const back = document.createElement('div');
    back.className = 'opp-cards';
    for (let i = 0; i < Math.min(p.handCount, 8); i++) back.appendChild(window.renderMiniBack());
    div.appendChild(back);
    c.appendChild(div);
  });
}

function renderPiles() {
  $('#deck-count').textContent = state.deckCount;
  const dp = $('#discard-pile');
  // remove old card if any
  const existing = dp.querySelector('.card, .empty-card');
  if (existing) existing.remove();
  if (state.discardTop) {
    const cardEl = window.renderCard(state.discardTop);
    cardEl.classList.add('disabled');
    dp.insertBefore(cardEl, dp.firstChild);
  } else {
    const empty = document.createElement('div');
    empty.className = 'empty-card';
    empty.id = 'discard-empty';
    empty.textContent = 'empty';
    dp.insertBefore(empty, dp.firstChild);
  }
}

$('#deck-pile').addEventListener('click', () => {
  if (myTurn() && state.phase === 'drawing') {
    socket.emit('draw-deck', {}, (r) => { if (!r.ok) flashError(r.reason); });
  }
});
$('#discard-pile').addEventListener('click', () => {
  if (myTurn() && state.phase === 'drawing' && state.discardTop) {
    socket.emit('draw-discard', {}, (r) => { if (!r.ok) flashError(r.reason); });
  }
});

function flashError(msg) {
  chatSystem('⚠ ' + msg);
}

function myTurn() {
  return state && state.players[state.turnIdx]?.id === myId;
}

function me() {
  return state.players.find(p => p.id === myId);
}

function renderMelds() {
  const area = $('#melds-area');
  area.innerHTML = '';
  state.players.forEach(p => {
    if (!p.laid || !p.melds || p.melds.length === 0) return;
    const wrap = document.createElement('div');
    wrap.className = 'player-melds';
    wrap.innerHTML = `<h4>${escapeHtml(p.name)}${p.id === myId ? ' (you)' : ''}</h4>`;
    p.melds.forEach((m, mi) => {
      const meldEl = document.createElement('div');
      meldEl.className = 'meld';
      meldEl.innerHTML = `<span class="meld-kind">${m.kind}</span>`;
      const cardsRow = document.createElement('div');
      cardsRow.style.display = 'flex';
      cardsRow.style.gap = '2px';
      m.cards.forEach(c => {
        const ce = window.renderCard(c, { small: true });
        ce.classList.add('disabled');
        cardsRow.appendChild(ce);
      });
      meldEl.appendChild(cardsRow);
      meldEl.dataset.playerId = p.id;
      meldEl.dataset.meldIndex = mi;
      wrap.appendChild(meldEl);
    });
    area.appendChild(wrap);
  });
}

function renderMyArea() {
  const m = me();
  if (!m) return;
  $('#me-name').textContent = m.name;
  $('#me-meta').textContent = `${m.hand?.length || 0} cards · ${m.score} pts${m.laid ? ' · 🏁 down' : ''}`;

  // Hand
  const hand = $('#my-hand');
  hand.innerHTML = '';
  (m.hand || []).forEach(c => {
    const el = window.renderCard(c);
    if (selectedIds.has(c.id)) el.classList.add('selected');
    el.addEventListener('click', () => toggleSelect(c.id));
    hand.appendChild(el);
  });

  // Buttons
  const isMyTurn = myTurn();
  const canDiscard = isMyTurn && state.phase === 'acting' && selectedIds.size === 1;
  const canLayDown = isMyTurn && state.phase === 'acting' && !m.laid;
  const canLayOff = isMyTurn && state.phase === 'acting' && m.laid && selectedIds.size === 1;

  $('#btn-discard').disabled = !canDiscard;
  $('#btn-lay-down').disabled = !canLayDown;
  $('#btn-lay-off').disabled = !canLayOff;

  $('#selection-info').textContent = selectedIds.size > 0 ? `${selectedIds.size} selected` : '';

  // Lay-down builder visibility
  if (layingDown) {
    show($('#laydown-builder'));
    renderBuilder();
  } else {
    hide($('#laydown-builder'));
  }
}

function toggleSelect(id) {
  if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);
  renderMyArea();
}

$('#btn-clear-sel').addEventListener('click', () => {
  selectedIds.clear();
  renderMyArea();
});

$('#btn-discard').addEventListener('click', () => {
  if (selectedIds.size !== 1) return;
  const cardId = [...selectedIds][0];
  socket.emit('discard', { cardId }, (r) => {
    if (!r.ok) flashError(r.reason);
    else selectedIds.clear();
  });
});

$('#btn-lay-down').addEventListener('click', () => {
  layingDown = true;
  pendingMelds = [];
  selectedIds.clear();
  renderMyArea();
});

$('#btn-cancel-down').addEventListener('click', () => {
  layingDown = false;
  pendingMelds = [];
  selectedIds.clear();
  renderMyArea();
});

$('#btn-add-trio').addEventListener('click', () => addPendingMeld('trio'));
$('#btn-add-run').addEventListener('click', () => addPendingMeld('run'));

function addPendingMeld(kind) {
  if (selectedIds.size === 0) {
    $('#builder-error').textContent = 'Select cards first';
    return;
  }
  const cardIds = [...selectedIds];
  // Just record it; server validates on confirm
  pendingMelds.push({ kind, cardIds });
  // Mark these card IDs as "used in builder" -- we keep them out of selection for clarity
  selectedIds.clear();
  $('#builder-error').textContent = '';
  renderMyArea();
}

function builderUsedIds() {
  const set = new Set();
  for (const m of pendingMelds) for (const id of m.cardIds) set.add(id);
  return set;
}

function renderBuilder() {
  const wrap = $('#builder-melds');
  wrap.innerHTML = '';
  pendingMelds.forEach((m, idx) => {
    const row = document.createElement('div');
    row.className = 'builder-meld';
    row.innerHTML = `<span class="meld-kind">${m.kind}</span>`;
    const cardsRow = document.createElement('div');
    cardsRow.className = 'meld-cards';
    m.cardIds.forEach(id => {
      const card = findCardInHand(id);
      if (card) {
        const ce = window.renderCard(card, { small: true });
        ce.classList.add('disabled');
        cardsRow.appendChild(ce);
      }
    });
    row.appendChild(cardsRow);
    const btn = document.createElement('button');
    btn.className = 'remove-meld';
    btn.textContent = 'Remove';
    btn.addEventListener('click', () => {
      pendingMelds.splice(idx, 1);
      renderMyArea();
    });
    row.appendChild(btn);
    wrap.appendChild(row);
  });
}

$('#btn-confirm-down').addEventListener('click', () => {
  if (pendingMelds.length === 0) {
    $('#builder-error').textContent = 'Add melds first';
    return;
  }
  socket.emit('lay-down', { melds: pendingMelds }, (r) => {
    if (!r.ok) {
      $('#builder-error').textContent = r.reason;
      return;
    }
    layingDown = false;
    pendingMelds = [];
    selectedIds.clear();
    renderMyArea();
  });
});

// ---- Lay off picker ----------------------------------------------------
$('#btn-lay-off').addEventListener('click', () => {
  if (selectedIds.size !== 1) return;
  const cardId = [...selectedIds][0];
  const targets = $('#layoff-targets');
  targets.innerHTML = '';
  state.players.forEach(p => {
    if (!p.laid) return;
    p.melds.forEach((m, mi) => {
      const div = document.createElement('div');
      div.className = 'layoff-target';
      div.innerHTML = `<div><strong>${escapeHtml(p.name)}</strong> — ${m.kind}</div>`;
      const row = document.createElement('div');
      row.className = 'meld-line';
      m.cards.forEach(c => {
        const ce = window.renderCard(c, { small: true });
        ce.classList.add('disabled');
        row.appendChild(ce);
      });
      div.appendChild(row);
      div.addEventListener('click', () => {
        socket.emit('lay-off', { cardId, targetPlayerId: p.id, meldIndex: mi }, (r) => {
          if (!r.ok) {
            flashError(r.reason);
          } else {
            selectedIds.clear();
            hide($('#modal-layoff'));
          }
        });
      });
      targets.appendChild(div);
    });
  });
  show($('#modal-layoff'));
});
$('#btn-cancel-layoff').addEventListener('click', () => hide($('#modal-layoff')));

// ---- Scores ------------------------------------------------------------
function renderScores(showNextBtn) {
  const t = $('#scores-table');
  t.innerHTML = '';
  // Header
  const head = document.createElement('tr');
  head.innerHTML = '<th>Player</th>';
  for (let i = 0; i < 7; i++) head.innerHTML += `<th>H${i + 1}</th>`;
  head.innerHTML += '<th>Total</th>';
  t.appendChild(head);
  // Sort by score asc
  const sorted = [...state.players].sort((a, b) => a.score - b.score);
  sorted.forEach((p, idx) => {
    const tr = document.createElement('tr');
    if (state.phase === 'finished' && idx === 0) tr.classList.add('winner-row');
    tr.innerHTML = `<td>${escapeHtml(p.name)}${p.id === myId ? ' (you)' : ''}</td>`;
    for (let i = 0; i < 7; i++) {
      const v = p.scoresByHand[i];
      tr.innerHTML += `<td>${v == null ? '—' : v}</td>`;
    }
    tr.innerHTML += `<td class="total">${p.score}</td>`;
    t.appendChild(tr);
  });
  // Title + buttons
  if (state.phase === 'finished') {
    $('#modal-scores-title').textContent = '🏆 Final Results — winner: ' + sorted[0].name;
    hide($('#btn-next-hand'));
  } else if (state.phase === 'between-rounds') {
    $('#modal-scores-title').textContent = `End of hand ${state.handIndex} — next contract: ${state.contract?.label || '...'}`;
    if (state.hostId === myId) show($('#btn-next-hand'));
    else hide($('#btn-next-hand'));
  } else {
    $('#modal-scores-title').textContent = 'Scoreboard';
    hide($('#btn-next-hand'));
  }
}
