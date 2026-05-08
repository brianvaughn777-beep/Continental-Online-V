// client.js — UI + socket glue (v2)
const socket = io();
let state = null;
let myId = null;
let selectedIds = new Set();
let layingDown = false;
let pendingMelds = []; // [{ kind: 'trio'|'run', cardIds: [] }]

// 3-row hand layout (client-side only): cardId -> rowIndex (0,1,2)
let handRowMap = new Map();
let lastSeenHand = -1;
let lastSeenHandCardIds = new Set();
let myRowPref = parseInt(sessionStorage.getItem('cont-rows') || '3', 10);
let lastTurnPlayerId = null;
let contraInterval = null;
let contraDecided = false;

// ---- Helpers ----------------------------------------------------------
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return Array.from(document.querySelectorAll(sel)); }
function showScreen(id) {
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#' + id).classList.add('active');
}
function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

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

function myTurn() {
  return state && state.players[state.turnIdx]?.id === myId;
}
function me() {
  return state.players.find(p => p.id === myId);
}

// ---- i18n -------------------------------------------------------------
window.currentLang = sessionStorage.getItem('cont-lang') || 'es';
document.documentElement.lang = window.currentLang;

function applyI18n() {
  $$('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    el.textContent = window.t(key);
  });
  // Placeholders
  $('#name-input').placeholder = window.t('namePlaceholder');
  // Rules text (HTML)
  const rt = $('#rules-text');
  if (rt) rt.innerHTML = window.t('rulesText');
  // Document language
  document.documentElement.lang = window.currentLang;
}

$$('#lang-toggle button').forEach(b => {
  b.addEventListener('click', () => {
    window.currentLang = b.dataset.lang;
    sessionStorage.setItem('cont-lang', window.currentLang);
    $$('#lang-toggle button').forEach(x => x.classList.toggle('active', x === b));
    applyI18n();
    if (state) { renderLobby(); renderGame(); }
  });
  b.classList.toggle('active', b.dataset.lang === window.currentLang);
});
applyI18n();

// ---- Start / Lobby ----------------------------------------------------
$('#btn-create').addEventListener('click', () => {
  const name = $('#name-input').value.trim();
  if (!name) return setError(window.t('enterName'));
  // first user gesture - prime audio
  try { window.SFX && window.SFX.select(); } catch(e) {}
  socket.emit('create-room', { name }, (r) => {
    if (!r.ok) return setError(r.reason);
    sessionStorage.setItem('cont-name', name);
  });
});

$('#btn-join').addEventListener('click', () => {
  const name = $('#name-input').value.trim();
  const code = $('#code-input').value.trim().toUpperCase();
  if (!name) return setError(window.t('enterName'));
  if (!code) return setError(window.t('enterCode'));
  try { window.SFX && window.SFX.select(); } catch(e) {}
  socket.emit('join-room', { name, code }, (r) => {
    if (!r.ok) return setError(r.reason);
    sessionStorage.setItem('cont-name', name);
  });
});

$('#name-input').value = sessionStorage.getItem('cont-name') || '';
if (location.hash && /^#[A-Z0-9]{4}$/.test(location.hash)) {
  $('#code-input').value = location.hash.slice(1);
}

$('#btn-start').addEventListener('click', () => {
  socket.emit('start-game', {}, (r) => { if (!r.ok) alert(r.reason); });
});
$('#btn-leave-lobby').addEventListener('click', () => location.reload());
$('#btn-leave').addEventListener('click', () => location.reload());

$('#btn-rules').addEventListener('click', () => show($('#modal-rules')));
$('#btn-close-rules').addEventListener('click', () => hide($('#modal-rules')));

$('#btn-scores').addEventListener('click', () => { renderScores(false); show($('#modal-scores')); });
$('#btn-close-scores').addEventListener('click', () => hide($('#modal-scores')));
$('#btn-next-hand').addEventListener('click', () => {
  socket.emit('next-hand', {}, (r) => { if (!r.ok) alert(r.reason); });
});

// ---- Settings (host only) ---------------------------------------------
function pushSettings(partial) {
  socket.emit('update-settings', { settings: partial });
}
$('#set-hints').addEventListener('change', (e) => pushSettings({ hints: e.target.checked }));
$('#set-contra').addEventListener('change', (e) => pushSettings({ contraEnabled: e.target.checked }));
$('#set-contra-seconds').addEventListener('change', (e) => {
  const v = Math.max(2, Math.min(20, parseInt(e.target.value || '5', 10)));
  e.target.value = v;
  pushSettings({ contraSeconds: v });
});
$$('input[name="hand-rows"]').forEach(r => {
  r.addEventListener('change', () => {
    if (r.checked) {
      myRowPref = parseInt(r.value, 10);
      sessionStorage.setItem('cont-rows', String(myRowPref));
      const hand = $('#my-hand');
      hand.classList.toggle('hand-rows-1', myRowPref === 1);
      hand.classList.toggle('hand-rows-3', myRowPref === 3);
      if (myRowPref === 1) {
        // Move all cards to row 0
        const me_ = me();
        if (me_) {
          handRowMap.clear();
          (me_.hand || []).forEach(c => handRowMap.set(c.id, 0));
        }
      }
      renderMyArea();
    }
  });
});

// ---- Chat -------------------------------------------------------------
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

function chatSystem(text) {
  const log = $('#chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg system';
  div.textContent = text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}
function chatAction(text) {
  const log = $('#chat-log');
  const div = document.createElement('div');
  div.className = 'chat-msg action';
  div.textContent = '• ' + text;
  log.appendChild(div);
  log.scrollTop = log.scrollHeight;
}

// ---- Socket state -----------------------------------------------------
socket.on('connect', () => {
  myId = socket.id;
  showScreen('screen-start');
});

let lastPhase = null;
let lastHand = -1;
let lastLastActionKey = null;

socket.on('state', (s) => {
  state = s;
  myId = socket.id;

  // Sync language to room setting on first state if user hasn't chosen
  if (!sessionStorage.getItem('cont-lang') && s.settings?.language) {
    window.currentLang = s.settings.language;
    applyI18n();
    $$('#lang-toggle button').forEach(b => b.classList.toggle('active', b.dataset.lang === window.currentLang));
  }

  if (s.phase === 'lobby') {
    showScreen('screen-lobby');
    renderLobby();
  } else {
    showScreen('screen-game');
    // New hand starting? reset row layout
    if (lastSeenHand !== s.handIndex) {
      handRowMap.clear();
      lastSeenHandCardIds = new Set();
      lastSeenHand = s.handIndex;
    }
    // Reconcile new vs old hand cards: any new card -> row 0
    const meNow = state.players.find(p => p.id === myId);
    const currentIds = new Set((meNow?.hand || []).map(c => c.id));
    for (const id of currentIds) {
      if (!lastSeenHandCardIds.has(id)) handRowMap.set(id, 0);
    }
    for (const id of [...handRowMap.keys()]) {
      if (!currentIds.has(id)) handRowMap.delete(id);
    }
    lastSeenHandCardIds = currentIds;

    renderGame();

    // Transitions
    if (s.phase === 'between-rounds' && lastPhase !== 'between-rounds') {
      renderScores(true);
      show($('#modal-scores'));
    }
    if (s.phase === 'finished' && lastPhase !== 'finished') {
      renderScores(true);
      show($('#modal-scores'));
      try { window.SFX && window.SFX.win(); } catch(e) {}
    }

    // Contra modal handling
    if (s.phase === 'contra-window' && s.contraWindow) {
      handleContraWindow(s);
    } else {
      hide($('#modal-contra'));
      if (contraInterval) { clearInterval(contraInterval); contraInterval = null; }
      contraDecided = false;
    }

    // Action notifications
    if (s.lastAction) {
      const key = JSON.stringify(s.lastAction) + ':' + s.handIndex;
      if (key !== lastLastActionKey) {
        lastLastActionKey = key;
        notifyAction(s.lastAction);
      }
    }

    // Sound on turn change to me
    const curId = s.players[s.turnIdx]?.id;
    if (curId === myId && curId !== lastTurnPlayerId && s.phase === 'drawing') {
      try { window.SFX && window.SFX.yourTurn(); } catch(e) {}
    }
    lastTurnPlayerId = curId;

    lastPhase = s.phase;
    lastHand = s.handIndex;
  }
});

function notifyAction(a) {
  const players = state.players;
  const nameOf = id => (players.find(p => p.id === id) || {}).name || '?';
  const T = window.t;
  switch (a.kind) {
    case 'draw-deck':
      chatAction(`${nameOf(a.playerId)} ${T('actionDrewDeck')}`);
      try { window.SFX && window.SFX.draw(); } catch(e) {}
      break;
    case 'draw-discard':
      chatAction(`${nameOf(a.playerId)} ${T('actionDrewDiscard')}`);
      try { window.SFX && window.SFX.draw(); } catch(e) {}
      break;
    case 'lay-down':
      chatAction(`${nameOf(a.playerId)} ${T('actionLaidDown')}`);
      try { window.SFX && window.SFX.laydown(); } catch(e) {}
      break;
    case 'lay-off':
      chatAction(`${nameOf(a.playerId)} ${T('actionLayOff')} ${nameOf(a.targetPlayerId)}`);
      try { window.SFX && window.SFX.layoff(); } catch(e) {}
      break;
    case 'joker-swap':
      chatAction(`${nameOf(a.playerId)} ${T('actionJokerSwap')}`);
      try { window.SFX && window.SFX.layoff(); } catch(e) {}
      break;
    case 'discard':
      try { window.SFX && window.SFX.discard(); } catch(e) {}
      break;
    case 'contra-taken':
      chatAction(`${nameOf(a.playerId)} ${T('actionContraTaken')}`);
      try { window.SFX && window.SFX.contraTake(); } catch(e) {}
      break;
    case 'hand-start':
      chatSystem(`${T('actionStartHand')} ${a.handIndex + 1} — ${T('contractLabel')}: ${a.contract.label}`);
      break;
    case 'hand-end': {
      const wname = nameOf(a.winnerId);
      let msg = `${wname} ${T('actionWentOut')}`;
      if (a.bonus) msg += ' ' + T('bonusMinusTen');
      chatSystem(msg);
      break;
    }
  }
}

socket.on('connect_error', () => setError('Could not connect to server'));

// ---- Lobby ------------------------------------------------------------
function renderLobby() {
  $('#lobby-code').textContent = state.roomCode;
  const url = location.origin + '/#' + state.roomCode;
  $('#share-url').textContent = url;
  const ul = $('#lobby-players');
  ul.innerHTML = '';
  state.players.forEach((p) => {
    const li = document.createElement('li');
    li.textContent = p.name + (p.id === myId ? window.t('you') : '');
    if (p.id === state.hostId) li.classList.add('host');
    ul.appendChild(li);
  });
  const isHost = state.hostId === myId;
  const enough = state.players.length >= 2;
  $('#btn-start').disabled = !(isHost && enough);

  // Settings
  $('#set-hints').checked = !!state.settings?.hints;
  $('#set-contra').checked = state.settings?.contraEnabled !== false;
  $('#set-contra-seconds').value = state.settings?.contraSeconds || 5;
  // Hand rows is per-client preference, not pushed
  const rowsRadio = document.querySelector(`input[name="hand-rows"][value="${myRowPref}"]`);
  if (rowsRadio) rowsRadio.checked = true;

  $('#settings-panel').classList.toggle('disabled', !isHost);
  $('#host-only-note').hidden = isHost;
}

// ---- Game -------------------------------------------------------------
function renderGame() {
  $('#game-code').textContent = state.roomCode;
  $('#hand-num').textContent = (state.handIndex || 0) + 1;
  $('#contract-label').textContent = state.contract ? state.contract.label : '';

  // Hint pill
  const pill = $('#hint-pill');
  if (state.hint && me() && !me().laid) {
    pill.hidden = false;
    if (state.hint.canLayDown) {
      pill.textContent = window.t('canLayDownHint');
      pill.classList.remove('cannot');
    } else {
      pill.textContent = window.t('cannotLayDownHint');
      pill.classList.add('cannot');
    }
  } else {
    pill.hidden = true;
  }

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
  const T = window.t;
  banner.classList.remove('my-turn');
  if (state.phase === 'contra-window') {
    banner.textContent = T('waitingContra');
    return;
  }
  if (cur.id === myId) {
    banner.classList.add('my-turn');
    if (state.phase === 'drawing') banner.textContent = T('yourTurnDraw');
    else if (state.phase === 'acting') banner.textContent = T('yourTurnAct');
  } else {
    banner.textContent = `${T('waitingFor')} ${cur.name}…`;
  }
}

function renderOpponents() {
  const c = $('#opponents');
  c.innerHTML = '';
  const T = window.t;
  state.players.forEach(p => {
    if (p.id === myId) return;
    const div = document.createElement('div');
    div.className = 'opponent';
    if (state.players[state.turnIdx]?.id === p.id) div.classList.add('current-turn');
    div.innerHTML = `
      <div class="opp-name">${escapeHtml(p.name)}${p.connected ? '' : ' ' + T('offline')}</div>
      <div class="opp-meta">${p.handCount} ${T('cards')} · ${p.score} ${T('pts')}${p.laid ? ' · 🏁 ' + T('laid') : ''}</div>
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
    empty.textContent = window.t('empty');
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
  try { window.SFX && window.SFX.error(); } catch(e) {}
}

function renderMelds() {
  const area = $('#melds-area');
  area.innerHTML = '';
  state.players.forEach(p => {
    if (!p.laid || !p.melds || p.melds.length === 0) return;
    const wrap = document.createElement('div');
    wrap.className = 'player-melds';
    wrap.innerHTML = `<h4>${escapeHtml(p.name)}${p.id === myId ? window.t('you') : ''}</h4>`;
    p.melds.forEach((m, mi) => {
      const meldEl = document.createElement('div');
      meldEl.className = 'meld';
      meldEl.innerHTML = `<span class="meld-kind">${m.kind}</span>`;
      const cardsRow = document.createElement('div');
      cardsRow.className = 'meld-cards';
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
  const T = window.t;
  $('#me-name').textContent = m.name;
  $('#me-meta').textContent = `${m.hand?.length || 0} ${T('cards')} · ${m.score} ${T('pts')}${m.laid ? ' · 🏁 ' + T('laid') : ''}`;

  const hand = $('#my-hand');
  hand.classList.toggle('hand-rows-1', myRowPref === 1);
  hand.classList.toggle('hand-rows-3', myRowPref === 3);

  // Ensure all cards have a row assignment
  (m.hand || []).forEach(c => {
    if (!handRowMap.has(c.id)) handRowMap.set(c.id, 0);
    if (myRowPref === 1) handRowMap.set(c.id, 0);
  });

  // Group by row
  const rows = [[], [], []];
  (m.hand || []).forEach(c => {
    const r = Math.min(2, Math.max(0, handRowMap.get(c.id) || 0));
    rows[r].push(c);
  });

  // Render
  for (let r = 0; r < 3; r++) {
    const rowEl = hand.querySelector(`.hand-row[data-row="${r}"]`);
    rowEl.innerHTML = '';
    rows[r].forEach(c => {
      const el = window.renderCard(c);
      if (selectedIds.has(c.id)) el.classList.add('selected');
      el.draggable = true;
      el.addEventListener('click', () => toggleSelect(c.id));
      el.addEventListener('dragstart', (ev) => {
        el.classList.add('dragging');
        ev.dataTransfer.setData('text/cont-card', c.id);
        ev.dataTransfer.effectAllowed = 'move';
      });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
      rowEl.appendChild(el);
    });
    rowEl.ondragover = (ev) => { ev.preventDefault(); rowEl.classList.add('row-drop-target'); };
    rowEl.ondragleave = () => rowEl.classList.remove('row-drop-target');
    rowEl.ondrop = (ev) => {
      ev.preventDefault();
      rowEl.classList.remove('row-drop-target');
      const id = ev.dataTransfer.getData('text/cont-card');
      if (id) {
        handRowMap.set(id, r);
        renderMyArea();
      }
    };
  }

  // Buttons
  const isMyTurn = myTurn();
  const canDiscard = isMyTurn && state.phase === 'acting' && selectedIds.size === 1;
  const canLayDown = isMyTurn && state.phase === 'acting' && !m.laid;
  const canLayOff = isMyTurn && state.phase === 'acting' && m.laid && selectedIds.size === 1;
  const canSwapJoker = isMyTurn && state.phase === 'acting' && m.laid && selectedIds.size === 1 && state.players.some(p => p.laid);

  $('#btn-discard').disabled = !canDiscard;
  $('#btn-lay-down').disabled = !canLayDown;
  $('#btn-lay-off').disabled = !canLayOff;
  $('#btn-swap-joker').disabled = !canSwapJoker;

  $('#selection-info').textContent = selectedIds.size > 0 ? `${selectedIds.size} ${T('selected')}` : '';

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
  try { window.SFX && window.SFX.select(); } catch(e) {}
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
    $('#builder-error').textContent = window.t('selectFirst');
    return;
  }
  const cardIds = [...selectedIds];
  pendingMelds.push({ kind, cardIds });
  selectedIds.clear();
  $('#builder-error').textContent = '';
  renderMyArea();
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
    btn.textContent = 'X';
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
    $('#builder-error').textContent = window.t('addFirst');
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

// ---- Lay off picker ---------------------------------------------------
$('#btn-lay-off').addEventListener('click', () => openMeldPicker('lay-off'));
$('#btn-swap-joker').addEventListener('click', () => openMeldPicker('joker-swap'));

function openMeldPicker(action) {
  if (selectedIds.size !== 1) return;
  const cardId = [...selectedIds][0];
  const targets = $('#layoff-targets');
  targets.innerHTML = '';
  state.players.forEach(p => {
    if (!p.laid) return;
    p.melds.forEach((m, mi) => {
      if (action === 'joker-swap' && m.kind !== 'run') return;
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
        if (action === 'lay-off') {
          socket.emit('lay-off', { cardId, targetPlayerId: p.id, meldIndex: mi }, (r) => {
            if (!r.ok) flashError(r.reason);
            else { selectedIds.clear(); hide($('#modal-layoff')); }
          });
        } else {
          socket.emit('joker-swap', { handCardId: cardId, targetPlayerId: p.id, meldIndex: mi }, (r) => {
            if (!r.ok) flashError(r.reason);
            else { selectedIds.clear(); hide($('#modal-layoff')); }
          });
        }
      });
      targets.appendChild(div);
    });
  });
  show($('#modal-layoff'));
}

$('#btn-cancel-layoff').addEventListener('click', () => hide($('#modal-layoff')));

// ---- Contra window ----------------------------------------------------
function handleContraWindow(s) {
  const cw = s.contraWindow;
  // Show the modal only if this player CAN take it (not the discarder, and not already requested)
  const isDiscarder = cw.byPlayerId === myId;
  const alreadyRequested = cw.requesters.includes(myId);
  if (isDiscarder || alreadyRequested || contraDecided) {
    hide($('#modal-contra'));
    if (contraInterval) { clearInterval(contraInterval); contraInterval = null; }
    return;
  }
  // Render the discard preview
  const preview = $('#contra-card-preview');
  preview.innerHTML = '';
  if (s.discardTop) {
    const ce = window.renderCard(s.discardTop);
    ce.classList.add('disabled');
    preview.appendChild(ce);
  }
  show($('#modal-contra'));
  try { window.SFX && window.SFX.contraOpen(); } catch(e) {}
  // Countdown
  if (contraInterval) clearInterval(contraInterval);
  const update = () => {
    const remaining = Math.max(0, Math.ceil((cw.expiresAt - Date.now()) / 1000));
    $('#contra-timeleft').textContent = remaining;
    if (remaining <= 0) {
      clearInterval(contraInterval);
      contraInterval = null;
      hide($('#modal-contra'));
    }
  };
  update();
  contraInterval = setInterval(update, 200);
}

$('#btn-contra-yes').addEventListener('click', () => {
  contraDecided = true;
  socket.emit('contra-request', {}, (r) => { if (!r.ok) flashError(r.reason); });
  hide($('#modal-contra'));
  if (contraInterval) { clearInterval(contraInterval); contraInterval = null; }
});
$('#btn-contra-no').addEventListener('click', () => {
  contraDecided = true;
  hide($('#modal-contra'));
  if (contraInterval) { clearInterval(contraInterval); contraInterval = null; }
});

// ---- Scores -----------------------------------------------------------
function renderScores(showNextBtn) {
  const t = $('#scores-table');
  t.innerHTML = '';
  const T = window.t;
  const head = document.createElement('tr');
  head.innerHTML = `<th>${T('player')}</th>`;
  for (let i = 0; i < 7; i++) head.innerHTML += `<th>H${i + 1}</th>`;
  head.innerHTML += `<th>${T('total')}</th>`;
  t.appendChild(head);
  const sorted = [...state.players].sort((a, b) => a.score - b.score);
  sorted.forEach((p, idx) => {
    const tr = document.createElement('tr');
    if (state.phase === 'finished' && idx === 0) tr.classList.add('winner-row');
    tr.innerHTML = `<td>${escapeHtml(p.name)}${p.id === myId ? T('you') : ''}</td>`;
    for (let i = 0; i < 7; i++) {
      const v = p.scoresByHand[i];
      tr.innerHTML += `<td>${v == null ? '—' : v}</td>`;
    }
    tr.innerHTML += `<td class="total">${p.score}</td>`;
    t.appendChild(tr);
  });
  if (state.phase === 'finished') {
    $('#modal-scores-title').textContent = T('finalResult') + ' ' + sorted[0].name;
    hide($('#btn-next-hand'));
  } else if (state.phase === 'between-rounds') {
    $('#modal-scores-title').textContent = `${T('endOfHand')} ${state.handIndex} — ${T('nextContract')}: ${state.contract?.label || '...'}`;
    if (state.hostId === myId) show($('#btn-next-hand'));
    else hide($('#btn-next-hand'));
  } else {
    $('#modal-scores-title').textContent = T('scoreboard');
    hide($('#btn-next-hand'));
  }
}
