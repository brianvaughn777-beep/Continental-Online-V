// cards.js — render an American-style playing card + Web Audio sound effects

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

// ---- Sound effects (Web Audio, no external files) ----------------------
let _audioCtx = null;
let _soundsEnabled = true;

function _ctx() {
  if (!_audioCtx) {
    try { _audioCtx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch (e) { _audioCtx = null; }
  }
  // Resume if suspended (browser autoplay policy requires user gesture)
  if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
}

function _envelope(node, ctx, attack, hold, release, peak = 0.25) {
  const t = ctx.currentTime;
  node.gain.cancelScheduledValues(t);
  node.gain.setValueAtTime(0.0001, t);
  node.gain.exponentialRampToValueAtTime(peak, t + attack);
  node.gain.setValueAtTime(peak, t + attack + hold);
  node.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

function _tone(freq, type, attack, hold, release, peak) {
  const ctx = _ctx();
  if (!ctx || !_soundsEnabled) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(gain).connect(ctx.destination);
  _envelope(gain, ctx, attack, hold, release, peak);
  osc.start();
  osc.stop(ctx.currentTime + attack + hold + release + 0.05);
}

function _noiseBurst(duration, peak) {
  const ctx = _ctx();
  if (!ctx || !_soundsEnabled) return;
  const buf = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const env = 1 - i / data.length;
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.value = peak;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 600;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
}

const SFX = {
  draw:    () => _noiseBurst(0.10, 0.12),                                   // soft swish
  discard: () => _noiseBurst(0.08, 0.10),
  select:  () => _tone(660, 'square', 0.005, 0.02, 0.06, 0.08),             // little click
  layoff:  () => { _tone(523, 'triangle', 0.005, 0.06, 0.10, 0.18); },      // C5
  laydown: () => {                                                          // C-E-G arpeggio
    _tone(523, 'triangle', 0.005, 0.08, 0.12, 0.18);
    setTimeout(() => _tone(659, 'triangle', 0.005, 0.08, 0.12, 0.18), 90);
    setTimeout(() => _tone(784, 'triangle', 0.005, 0.10, 0.18, 0.20), 180);
  },
  contraOpen: () => { _tone(880, 'sine', 0.01, 0.10, 0.15, 0.16); },        // alert
  contraTake: () => {
    _tone(440, 'sawtooth', 0.005, 0.06, 0.10, 0.18);
    setTimeout(() => _tone(330, 'sawtooth', 0.005, 0.06, 0.14, 0.18), 80);
  },
  win: () => {                                                              // fanfare
    _tone(523, 'triangle', 0.005, 0.10, 0.10, 0.20);
    setTimeout(() => _tone(659, 'triangle', 0.005, 0.10, 0.10, 0.20), 120);
    setTimeout(() => _tone(784, 'triangle', 0.005, 0.10, 0.10, 0.20), 240);
    setTimeout(() => _tone(1046, 'triangle', 0.005, 0.20, 0.30, 0.22), 360);
  },
  yourTurn: () => { _tone(740, 'sine', 0.01, 0.08, 0.12, 0.14); },
  error:   () => { _tone(180, 'square', 0.005, 0.10, 0.10, 0.16); },
};

function setSoundsEnabled(on) { _soundsEnabled = !!on; }

window.renderCard = renderCard;
window.renderMiniBack = renderMiniBack;
window.SFX = SFX;
window.setSoundsEnabled = setSoundsEnabled;
