// cards.js — render an American-style playing card as a DOM node

const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_RED = { H: true, D: true };

function renderCard(card, opts = {}) {
  const el = document.createElement('div');
  el.className = 'card';
  if (opts.small) el.classList.add('small');
  if (card.joker) {
    el.classList.add('joker');
    el.innerHTML = `
      <div class="corner tl">★</div>
      <div class="center-pip">JOKER</div>
      <div class="corner br">★</div>
    `;
  } else {
    if (SUIT_RED[card.suit]) el.classList.add('red');
    const glyph = SUIT_GLYPH[card.suit];
    const rank = card.rank;
    el.innerHTML = `
      <div class="corner tl">${rank}<br>${glyph}</div>
      <div class="center-pip">${glyph}</div>
      <div class="corner br">${rank}<br>${glyph}</div>
    `;
  }
  el.dataset.cardId = card.id;
  return el;
}

function renderMiniBack() {
  const el = document.createElement('div');
  el.className = 'mini-back';
  return el;
}

window.renderCard = renderCard;
window.renderMiniBack = renderMiniBack;
