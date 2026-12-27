// Karta 21 — blekdjek jangi, bot va onlayn
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function makeDeck() {
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ r, s });
  return shuffle(d);
}
function cardValue(r) {
  if (r === 'A') return 11;
  if (r === 'J' || r === 'Q' || r === 'K') return 10;
  return Number(r);
}
function handTotal(cards) {
  let sum = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 'A') aces += 1;
    sum += cardValue(c.r);
  }
  while (sum > 21 && aces > 0) { sum -= 10; aces -= 1; }
  return sum;
}
function isRed(c) { return c.s === '♥' || c.s === '♦'; }

export function init() {
  const deck = makeDeck();
  const hands = [[deck.pop(), deck.pop()], [deck.pop(), deck.pop()]];
  return { deck, hands, totals: [handTotal(hands[0]), handTotal(hands[1])], turn: 0, stood: [false, false], result: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let botTimer = 0;
  let prevCounts = [state.hands[0].length, state.hands[1].length];
  let prevDiscard = 0;

  const style = document.createElement('style');
  style.textContent = `
    .k21-status { font-size: 12px; color: #e9f5ee; font-weight: 700; text-align:center; margin-top: 6px; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
    .k21-total { display:inline-block; min-width: 34px; text-align:center; padding: 2px 8px; border-radius: 999px; background: rgba(0,0,0,.45); border: 1px solid rgba(255,255,255,.2); font-weight: 900; font-size: 13px; margin-left: 6px; vertical-align: middle; }
    .k21-total.bust { color: #ff8a93; border-color: rgba(255,90,100,.7); }
    .k21-total.good { color: #7dffb8; border-color: rgba(80,230,150,.6); }
    .k21-bottom { display:flex; flex-direction:column; align-items:center; gap:8px; }
    .k21-player-name { font-size: 11px; letter-spacing:.08em; text-transform: uppercase; color: rgba(255,255,255,.62); font-weight: 800; }
    .k21-player-name.active { color: #ffd66b; }
    .k21-card-wrap { margin-left: -14px; }
    .k21-card-wrap:first-child { margin-left: 0; }
    .k21-hand { display:flex; align-items:flex-end; justify-content:center; min-height: 92px; }
    .k21-hand.small .playing-card { transform: scale(.8); transform-origin: bottom center; }
    .k21-hand.small { min-height: 74px; }
  `;
  document.head.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'felt';
  wrap.innerHTML = `
    <div class="zone">
      <div class="k21-player-name" id="opp-name"></div>
      <div class="k21-hand small" id="opp-hand"></div>
    </div>
    <div class="center-row">
      <div class="pile" id="deck-pile"><div class="playing-card back"></div></div>
      <div style="text-align:center;">
        <div style="font-size:38px; filter: drop-shadow(0 8px 10px rgba(0,0,0,.5));">🃏</div>
        <div id="k21-status" class="k21-status"></div>
      </div>
    </div>
    <div class="zone k21-bottom">
      <div class="k21-player-name" id="me-name"></div>
      <div class="k21-hand" id="me-hand"></div>
      <div class="btn-row" id="k21-actions"></div>
      <div class="hint" id="k21-hint" style="background:rgba(0,0,0,.45);"></div>
    </div>`;
  ctx.root.appendChild(wrap);
  const oppNameEl = wrap.querySelector('#opp-name');
  const meNameEl = wrap.querySelector('#me-name');
  const oppHandEl = wrap.querySelector('#opp-hand');
  const meHandEl = wrap.querySelector('#me-hand');
  const actionsEl = wrap.querySelector('#k21-actions');
  const statusEl = wrap.querySelector('#k21-status');
  const hintEl = wrap.querySelector('#k21-hint');

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat); }

  function cardHtml(c, extraCls = '') {
    return `<div class="playing-card ${isRed(c) ? 'red' : ''} ${extraCls}"><span class="corner">${c.r}<br>${c.s}</span><span class="pip">${c.s}</span><span class="corner br">${c.r}<br>${c.s}</span></div>`;
  }

  function totalLabel(seat) {
    const t = state.totals[seat];
    const cls = t > 21 ? 'bust' : t === 21 ? 'good' : '';
    return `<span class="k21-total ${cls}">${t}</span>`;
  }

  function render() {
    const oppSeat = 1 - mySeat();
    oppNameEl.innerHTML = `${escapeHtml(ctx.names[oppSeat] || 'Raqib')} ${totalLabel(oppSeat)}`;
    meNameEl.innerHTML = `${escapeHtml(ctx.names[mySeat()] || 'Siz')} ${totalLabel(mySeat())}`;
    oppNameEl.classList.toggle('active', state.turn === oppSeat && !state.result);
    meNameEl.classList.toggle('active', state.turn === mySeat() && !state.result);

    // Raqib qo‘li
    const oppNew = state.hands[oppSeat].length > prevCounts[oppSeat];
    oppHandEl.innerHTML = state.hands[oppSeat].map((c, i) => `<div class="k21-card-wrap">${cardHtml(c, oppNew && i === state.hands[oppSeat].length - 1 ? 'deal' : '')}</div>`).join('');
    // Mening qo‘lim
    const myNew = state.hands[mySeat()].length > prevCounts[mySeat()];
    meHandEl.innerHTML = state.hands[mySeat()].map((c, i) => `<div class="k21-card-wrap">${cardHtml(c, myNew && i === state.hands[mySeat()].length - 1 ? 'deal' : '')}</div>`).join('');
    prevCounts = [state.hands[0].length, state.hands[1].length];

    // Amallar
    actionsEl.innerHTML = '';
    if (!state.result && isMyTurn() && !state.stood[mySeat()]) {
      const hit = document.createElement('button');
      hit.className = 'btn small';
      hit.textContent = '🃏 Karta olish';
      hit.onclick = () => doHit();
      const stand = document.createElement('button');
      stand.className = 'btn small ghost';
      stand.textContent = '✋ To‘xtash';
      stand.onclick = () => doStand(mySeat());
      actionsEl.append(hit, stand);
    }

    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : state.result === 'p1' ? 1 : -1;
      statusEl.textContent = winSeat === -1 ? '🤝 Durang' : winSeat === ctx.seat ? '🏆 Siz yutdingiz!' : `😔 ${ctx.mode === 'bot' ? 'Bot' : 'Raqib'} yutdi`;
      ctx.setStatus(winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : 'Mag‘lubiyat', null);
    } else if (isMyTurn()) {
      statusEl.textContent = 'Sizning navbatingiz';
      ctx.setStatus('Sizning navbatingiz', state.turn);
    } else {
      statusEl.textContent = ctx.mode === 'bot' ? '🤖 Bot o‘ylayapti...' : '⏳ Raqib o‘ylayapti...';
      ctx.setStatus(ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati', state.turn);
    }
    hintEl.innerHTML = 'Maqsad — <b>21</b> ga yaqinroq bo‘lish. 21 dan oshsangiz yutqazasiz.';
  }

  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function escapeHtml2(s) { return escapeHtml(s); }

  function drawCard() {
    if (!state.deck.length) state.deck = makeDeck().slice(0, 26);
    return state.deck.pop();
  }

  function decide() {
    const [a, b] = state.totals;
    state.result = a > b ? 'p0' : b > a ? 'p1' : 'draw';
    state.turn = 0;
  }

  function advanceFrom(seat) {
    if (state.result) return;
    if (state.stood[0] && state.stood[1]) { decide(); return; }
    state.turn = 1 - seat;
    if (state.stood[state.turn]) state.turn = seat;
  }

  function finishIfNeeded() {
    if (!state.result) return;
    if (state.result === 'draw') ctx.finish('draw');
    else ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
  }

  function afterAction() {
    render();
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function doHit() {
    const seat = state.turn;
    if (state.result || state.stood[seat]) return;
    const card = drawCard();
    state.hands[seat].push(card);
    state.totals[seat] = handTotal(state.hands[seat]);
    if (state.totals[seat] > 21) {
      state.result = seat === 0 ? 'p1' : 'p0';
      if (seat === 0) state.turn = 1; else state.turn = 0;
    } else if (state.totals[seat] === 21) {
      state.stood[seat] = true;
      advanceFrom(seat);
    }
    afterAction();
  }

  function doStand(seat) {
    if (state.result) return;
    state.stood[seat] = true;
    advanceFrom(seat);
    afterAction();
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1) return;
      const t = state.totals[1];
      const hit = t < 15 || (t < 17 && Math.random() < 0.55);
      if (hit) doHit();
      else doStand(1);
    }, ctx.easy ? 750 : 600);
  }

  render();
  maybeBot();

  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      render();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      wrap.remove();
      style.remove();
    },
  };
}
