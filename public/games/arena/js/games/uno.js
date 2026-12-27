// UNO — rangli kartalar jangi, bot va onlayn
const COLORS = ['r', 'y', 'g', 'b'];
const COLOR_NAMES = { r: 'Qizil', y: 'Sariq', g: 'Yashil', b: 'Ko‘k' };
const COLOR_HEX = { r: '#d92b3a', y: '#f2b705', g: '#1f9d55', b: '#2274d4' };

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function buildDeck() {
  const d = [];
  for (const c of COLORS) {
    d.push({ c, v: '0' });
    for (let n = 1; n <= 9; n += 1) { d.push({ c, v: String(n) }); d.push({ c, v: String(n) }); }
    for (const v of ['skip', 'rev', 'd2']) { d.push({ c, v }); d.push({ c, v }); }
  }
  for (let i = 0; i < 4; i += 1) { d.push({ c: 'w', v: 'wild' }); d.push({ c: 'w', v: 'd4' }); }
  return d;
}
function label(v) {
  if (v === 'skip') return '⊘';
  if (v === 'rev') return '⇄';
  if (v === 'd2') return '+2';
  if (v === 'wild') return 'W';
  if (v === 'd4') return '+4';
  return v;
}
const isNum = (v) => /^[0-9]$/.test(v);
function playable(card, top, color) {
  if (card.c === 'w') return true;
  if (card.c === color) return true;
  return card.v === top.v;
}

export function init() {
  const deck = shuffle(buildDeck());
  const hands = [[], []];
  for (let i = 0; i < 7; i += 1) { hands[0].push(deck.pop()); hands[1].push(deck.pop()); }
  let top = deck.pop();
  let guard = 0;
  while (!isNum(top.v) && guard < 100) { deck.unshift(top); top = deck.pop(); guard += 1; }
  if (top.c === 'w') { top = { c: 'r', v: '5' }; }
  return { deck, hands, discard: [top], color: top.c, turn: 0, result: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let botTimer = 0;
  let prevCounts = [state.hands[0].length, state.hands[1].length];
  let pendingWild = null;

  const style = document.createElement('style');
  style.textContent = `
    .u-card { width: clamp(58px, 15vw, 82px); height: clamp(86px, 22vw, 120px); border-radius: 10px; position: relative; flex-shrink: 0;
      box-shadow: 0 8px 16px rgba(0,0,0,.5), inset 0 0 0 3px #fff; overflow:hidden; user-select:none; transition: transform .16s, box-shadow .16s; margin-left: -18px;
      display:flex; align-items:center; justify-content:center; font-weight:900; color:#fff; }
    .u-card:first-child { margin-left: 0; }
    .u-card.r { background: radial-gradient(circle at 30% 20%, #ff5a68, #b31424 70%); }
    .u-card.y { background: radial-gradient(circle at 30% 20%, #ffd95a, #d99904 70%); color:#3a2600; }
    .u-card.g { background: radial-gradient(circle at 30% 20%, #4fdd8c, #137a40 70%); }
    .u-card.b { background: radial-gradient(circle at 30% 20%, #63b8ff, #1454b0 70%); }
    .u-card.w { background: conic-gradient(from 45deg, #e0374a, #f2b705, #1f9d55, #2274d4, #e0374a); }
    .u-card .oval { position:absolute; width: 72%; height: 58%; border-radius: 50%; background: rgba(255,255,255,.94); display:flex; align-items:center; justify-content:center; transform: rotate(-24deg);
      box-shadow: 0 2px 6px rgba(0,0,0,.25); font-size: clamp(22px, 6.2vw, 32px); color:#111; }
    .u-card.y .oval { color:#7a5200; }
    .u-card .tl { position:absolute; top:4px; left:6px; font-size: clamp(11px, 3vw, 14px); line-height:1; text-shadow: 0 1px 2px rgba(0,0,0,.35); }
    .u-card .br { position:absolute; bottom:4px; right:6px; font-size: clamp(11px, 3vw, 14px); line-height:1; transform: rotate(180deg); text-shadow: 0 1px 2px rgba(0,0,0,.35); }
    .u-card.back { background: radial-gradient(circle at 30% 25%, #3b6fe0, #122a70 75%); margin-left: -26px; }
    .u-card.back::after { content:'UNO'; position:absolute; font-size: clamp(13px, 3.6vw, 18px); font-weight:900; letter-spacing:.04em; color:#fff; transform: rotate(-22deg); text-shadow: 0 2px 4px rgba(0,0,0,.5); background:#111; padding: 3px 7px; border-radius: 8px; border: 2px solid #fff; }
    .u-card.playable { cursor: pointer; }
    .u-card.playable:hover { transform: translateY(-16px) scale(1.05); box-shadow: 0 16px 28px rgba(0,0,0,.6), 0 0 0 3px #ffd66b; z-index: 3; }
    .u-hand { display:flex; justify-content:center; align-items:flex-end; min-height: 110px; padding: 0 4px; max-width: 100%; }
    .u-hand.opp { min-height: 80px; }
    .u-hand.opp .u-card { width: clamp(40px, 10vw, 54px); height: clamp(58px, 14vw, 78px); margin-left: -28px; }
    .u-hand.opp .u-card.back::after { font-size: 9px; padding: 1px 4px; border-width: 1px; }
    .u-center { display:flex; align-items:center; justify-content:center; gap: 18px; flex:1; width:100%; position:relative; z-index:2; }
    .u-pile { position: relative; }
    .u-pile .u-card { margin:0; }
    .u-pile .u-card + .u-card { position:absolute; inset:0; }
    .u-color-ring { width: 42px; height: 42px; border-radius: 50%; border: 4px solid #fff; box-shadow: 0 8px 18px rgba(0,0,0,.55), inset 0 4px 10px rgba(255,255,255,.35); }
    .u-status { position:relative; z-index:2; text-align:center; color:#fff; font-weight:800; font-size: 13px; text-shadow: 0 2px 8px rgba(0,0,0,.6); min-height: 18px; }
    .u-badge { display:inline-block; margin-left:6px; background: rgba(0,0,0,.45); padding: 2px 9px; border-radius: 999px; font-size: 11px; border:1px solid rgba(255,255,255,.22); }
    .color-pick .panel { max-width: 330px; }
    .color-swatch.r { background: linear-gradient(145deg, #ff5a68, #a71222); }
    .color-swatch.y { background: linear-gradient(145deg, #ffd95a, #c98c00); color:#2e1e00; }
    .color-swatch.g { background: linear-gradient(145deg, #4fdd8c, #0f6a36); }
    .color-swatch.b { background: linear-gradient(145deg, #63b8ff, #104a9e); }
  `;
  document.head.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'felt';
  wrap.innerHTML = `
    <div class="zone">
      <div class="zone-label" id="u-opp"></div>
      <div class="u-hand opp" id="u-opp-hand"></div>
    </div>
    <div class="u-status" id="u-status"></div>
    <div class="u-center">
      <div class="u-pile">
        <div class="u-card back" id="u-deck" style="cursor:pointer;" title="Karta olish"></div>
      </div>
      <div class="u-pile" id="u-discard"></div>
      <div class="u-color-ring" id="u-color"></div>
    </div>
    <div class="zone" style="gap:6px;">
      <div class="zone-label" id="u-me"></div>
      <div class="u-hand" id="u-me-hand"></div>
      <div class="uno-btn-row" id="u-actions"></div>
    </div>
    <div class="color-pick hidden" id="u-colorpick">
      <div class="panel">
        <h3 style="color:#fff;">Rangni tanlang</h3>
        <p>Keyingi yurish uchun rang.</p>
        <div class="color-grid" id="u-colorgrid"></div>
      </div>
    </div>`;
  ctx.root.appendChild(wrap);

  const oppEl = wrap.querySelector('#u-opp');
  const meEl = wrap.querySelector('#u-me');
  const oppHandEl = wrap.querySelector('#u-opp-hand');
  const meHandEl = wrap.querySelector('#u-me-hand');
  const discardEl = wrap.querySelector('#u-discard');
  const colorEl = wrap.querySelector('#u-color');
  const statusEl = wrap.querySelector('#u-status');
  const actionsEl = wrap.querySelector('#u-actions');
  const deckEl = wrap.querySelector('#u-deck');
  const colorPickEl = wrap.querySelector('#u-colorpick');
  const colorGridEl = wrap.querySelector('#u-colorgrid');

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function cardHtml(card, cls = '') {
    const l = label(card.v);
    return `<div class="u-card ${card.c} ${cls}" data-c="${card.c}" data-v="${card.v}"><span class="tl">${l}</span><span class="oval">${l}</span><span class="br">${l}</span></div>`;
  }

  function reshuffleIfNeeded() {
    if (state.deck.length > 0) return;
    const top = state.discard[state.discard.length - 1];
    const rest = state.discard.slice(0, -1);
    for (const c of rest) if (c.c === 'w') { c.c = COLORS[Math.floor(Math.random() * 4)]; c.v = 'wild'; }
    // Jokerlar oddiy kartaga aylanmasin: ularni shunchaki aralashtiramiz
    const deck = [];
    for (const c of rest) deck.push(c.c === 'w' ? { c: COLORS[Math.floor(Math.random() * 4)], v: 'wild' } : c);
    state.deck = shuffle(deck.length ? deck : [{ c: 'r', v: '7' }]);
    state.discard = [top];
  }

  function drawOne(seat) {
    reshuffleIfNeeded();
    const card = state.deck.pop();
    if (card) state.hands[seat].push(card);
    return card;
  }

  function render() {
    const oppSeat = 1 - mySeat();
    oppEl.innerHTML = `${esc(ctx.names[oppSeat] || 'Raqib')} <span class="u-badge">${state.hands[oppSeat].length} karta</span>`;
    meEl.innerHTML = `${esc(ctx.names[mySeat()] || 'Siz')} <span class="u-badge">${state.hands[mySeat()].length} karta</span>`;

    const oppNew = state.hands[oppSeat].length > prevCounts[oppSeat];
    oppHandEl.innerHTML = state.hands[oppSeat].map((_, i) => `<div class="u-card back ${oppNew && i === state.hands[oppSeat].length - 1 ? 'deal' : ''}"></div>`).join('');

    const top = state.discard[state.discard.length - 1];
    const topHtml = top ? (top.c === 'w' ? `<div class="u-card w"><span class="tl">${label(top.v)}</span><span class="oval">${label(top.v)}</span><span class="br">${label(top.v)}</span></div>` : cardHtml(top)) : '';
    discardEl.innerHTML = topHtml;
    const topCard = discardEl.firstElementChild;
    if (topCard) topCard.classList.add('discard-top');

    colorEl.style.background = COLOR_HEX[state.color] || '#888';
    colorEl.style.boxShadow = `0 8px 18px rgba(0,0,0,.55), 0 0 22px ${COLOR_HEX[state.color]}88, inset 0 4px 10px rgba(255,255,255,.35)`;

    const myNew = state.hands[mySeat()].length > prevCounts[mySeat()];
    const myCanPlay = isMyTurn() && !state.result;
    meHandEl.innerHTML = state.hands[mySeat()].map((c, i) => {
      const can = myCanPlay && playable(c, top, state.color);
      return cardHtml(c, `${myNew && i === state.hands[mySeat()].length - 1 ? 'deal ' : ''}${can ? 'playable' : ''}`.trim());
    }).join('');
    prevCounts = [state.hands[0].length, state.hands[1].length];

    actionsEl.innerHTML = '';
    if (myCanPlay) {
      const b = document.createElement('button');
      b.className = 'btn small ghost';
      b.textContent = '🃏 Karta olish';
      b.onclick = () => doDraw();
      actionsEl.appendChild(b);
    }

    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : 1;
      const txt = winSeat === ctx.seat ? '🏆 Siz yutdingiz!' : `😔 ${ctx.mode === 'bot' ? 'Bot' : 'Raqib'} yutdi`;
      statusEl.textContent = txt;
      ctx.setStatus(winSeat === ctx.seat ? 'Siz yutdingiz!' : 'Mag‘lubiyat', null);
    } else if (isMyTurn()) {
      statusEl.textContent = 'Sizning navbatingiz — mos kartani tashlang yoki karta oling';
      ctx.setStatus('Sizning navbatingiz', state.turn);
    } else {
      statusEl.textContent = ctx.mode === 'bot' ? '🤖 Bot o‘ylayapti...' : '⏳ Raqib o‘ylayapti...';
      ctx.setStatus(ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati', state.turn);
    }
  }

  function finishIfNeeded() {
    if (!state.result) return;
    ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
  }

  function afterAction() {
    render();
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function doPlay(seat, idx, chosenColor) {
    const card = state.hands[seat][idx];
    if (!card || state.result) return;
    state.hands[seat].splice(idx, 1);
    state.discard.push(card);
    state.color = card.c === 'w' ? chosenColor : card.c;
    if (state.hands[seat].length === 0) {
      state.result = seat === 0 ? 'p0' : 'p1';
      state.turn = seat;
      afterAction();
      return;
    }
    let next = 1 - seat;
    if (card.v === 'skip' || card.v === 'rev') {
      next = seat;
    } else if (card.v === 'd2') {
      drawOne(1 - seat); drawOne(1 - seat);
      next = seat;
    } else if (card.v === 'd4') {
      for (let i = 0; i < 4; i += 1) drawOne(1 - seat);
      next = seat;
    }
    state.turn = next;
    afterAction();
  }

  function doDraw() {
    const seat = state.turn;
    if (state.result) return;
    drawOne(seat);
    state.turn = 1 - seat;
    afterAction();
  }

  function onHandClick(e) {
    const el = e.target.closest('.u-card.playable');
    if (!el) return;
    if (!isMyTurn()) return;
    const seat = mySeat();
    const cards = [...meHandEl.children];
    const idx = cards.indexOf(el);
    if (idx < 0) return;
    const card = state.hands[seat][idx];
    if (!card) return;
    if (card.c === 'w') { openColorPick(idx); return; }
    doPlay(seat, idx);
  }

  function openColorPick(idx) {
    pendingWild = idx;
    colorGridEl.innerHTML = COLORS.map((c) => `<button class="color-swatch ${c}" data-col="${c}">${COLOR_NAMES[c]}</button>`).join('');
    colorGridEl.querySelectorAll('.color-swatch').forEach((b) => {
      b.onclick = () => {
        const col = b.dataset.col;
        colorPickEl.classList.add('hidden');
        if (pendingWild != null) { const i = pendingWild; pendingWild = null; doPlay(mySeat(), i, col); }
      };
    });
    colorPickEl.classList.remove('hidden');
  }

  function botPickCard(seat, top) {
    const hand = state.hands[seat];
    const opts = [];
    for (let i = 0; i < hand.length; i += 1) {
      if (!playable(hand[i], top, state.color)) continue;
      let score = 1;
      const v = hand[i].v;
      if (v === 'd4') score = 9;
      else if (v === 'd2') score = 8;
      else if (v === 'skip' || v === 'rev') score = 7;
      else if (hand[i].c === 'w') score = 5;
      else if (!isNum(v)) score = 4;
      else score = 2 + Number(v) / 10;
      // Raqibning qolgan kartasi kam bo‘lsa, hujum kartalari zo‘r
      if (state.hands[1 - seat].length <= 2 && (v === 'd4' || v === 'd2' || v === 'skip' || v === 'rev')) score += 6;
      opts.push({ i, score, card: hand[i] });
    }
    if (!opts.length) return null;
    if (ctx.easy && Math.random() < 0.35) return opts[Math.floor(Math.random() * opts.length)];
    opts.sort((a, b) => b.score - a.score);
    return opts[0];
  }

  function botColor(seat) {
    const counts = { r: 0, y: 0, g: 0, b: 0 };
    for (const c of state.hands[seat]) if (c.c !== 'w') counts[c.c] += 1;
    let best = 'r';
    for (const c of COLORS) if (counts[c] > counts[best]) best = c;
    return best;
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1) return;
      const top = state.discard[state.discard.length - 1];
      const pick = botPickCard(1, top);
      if (pick) {
        const chosen = pick.card.c === 'w' ? botColor(1) : state.color;
        doPlay(1, pick.i, chosen);
      } else {
        doDraw();
      }
    }, ctx.easy ? 800 : 650);
  }

  meHandEl.addEventListener('click', onHandClick);
  deckEl.addEventListener('click', () => { if (isMyTurn()) doDraw(); });

  render();
  maybeBot();

  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      pendingWild = null;
      colorPickEl.classList.add('hidden');
      render();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      meHandEl.removeEventListener('click', onHandClick);
      wrap.remove();
      style.remove();
    },
  };
}
