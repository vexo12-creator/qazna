// Bomba · Xazina — 5x5 sandiqlar, oltin va bomba, bot va onlayn
const SIZE = 5;
const BOMBS = 4;
const GOLD_VALUES = [10, 15, 20, 25, 30, 40, 50];
const BOMB_PENALTY = 15;

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function init() {
  const tiles = [];
  for (let i = 0; i < BOMBS; i += 1) tiles.push({ t: 'bomb', v: 0 });
  for (const v of GOLD_VALUES) tiles.push({ t: 'gold', v });
  while (tiles.length < SIZE * SIZE) tiles.push({ t: 'empty', v: 0 });
  shuffle(tiles);
  return { tiles, open: Array(SIZE * SIZE).fill(false), scores: [0, 0], turn: 0, result: null };
}

function goldLeft(tiles, open) {
  let n = 0;
  for (let i = 0; i < tiles.length; i += 1) if (!open[i] && tiles[i].t === 'gold') n += 1;
  return n;
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let botTimer = 0;

  const wrap = document.createElement('div');
  wrap.className = 'treasure-bg';
  wrap.innerHTML = `
    <div class="tgrid" id="tgrid"></div>
    <div class="stage-ui">
      <div class="scorebar">
        <div class="sbox" id="sb0"><span class="dot" style="background:#ffc84d"></span><div><div class="nm" id="nm0"></div><div class="sc" id="sc0">0</div></div></div>
        <div class="sbox" id="sb1"><span class="dot" style="background:#32c6ff"></span><div><div class="nm" id="nm1"></div><div class="sc" id="sc1">0</div></div></div>
      </div>
      <div class="hint" id="bhint"></div>
    </div>`;
  ctx.root.appendChild(wrap);
  const grid = wrap.querySelector('#tgrid');
  const sb0 = wrap.querySelector('#sb0'), sb1 = wrap.querySelector('#sb1');
  const nm0 = wrap.querySelector('#nm0'), nm1 = wrap.querySelector('#nm1');
  const sc0 = wrap.querySelector('#sc0'), sc1 = wrap.querySelector('#sc1');
  const bhint = wrap.querySelector('#bhint');
  nm0.textContent = ctx.names[0] || 'Siz';
  nm1.textContent = ctx.names[1] || 'Raqib';

  const tiles = [];
  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const b = document.createElement('button');
    b.className = 'tile';
    b.dataset.i = String(i);
    b.type = 'button';
    b.setAttribute('aria-label', 'Sandiq ' + (i + 1));
    b.innerHTML = '<span class="ico"></span><span class="val"></span>';
    b.addEventListener('click', (e) => onTile(i, e));
    grid.appendChild(b);
    tiles.push(b);
  }

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function myTurn() { return !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat); }

  function render(animateIdx = -1) {
    for (let i = 0; i < tiles.length; i += 1) {
      const el = tiles[i];
      const o = state.open[i];
      const t = state.tiles[i];
      el.classList.toggle('open', o);
      el.classList.toggle('gold', o && t.t === 'gold');
      el.classList.toggle('bomb', o && t.t === 'bomb');
      const ico = el.querySelector('.ico'), val = el.querySelector('.val');
      if (!o) { ico.textContent = '🎁'; val.textContent = ''; }
      else if (t.t === 'gold') { ico.textContent = '🪙'; val.textContent = '+' + t.v; el.style.setProperty('--tw', '1'); }
      else if (t.t === 'bomb') { ico.textContent = '💥'; val.textContent = '-' + BOMB_PENALTY; }
      else { ico.textContent = '🕸️'; val.textContent = ''; }
      el.disabled = o;
      if (i === animateIdx) { el.classList.remove('pop', 'shake'); void el.offsetWidth; el.classList.add(t.t === 'bomb' ? 'shake' : 'pop'); }
    }
    sc0.textContent = String(state.scores[0]);
    sc1.textContent = String(state.scores[1]);
    sb0.classList.toggle('active', !state.result && state.turn === 0);
    sb1.classList.toggle('active', !state.result && state.turn === 1);
    if (state.result) {
      const win = state.result === 'draw' ? 'Durang' : state.result === 'p0' ? (ctx.seat === 0 ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi')) : (ctx.seat === 1 ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi'));
      bhint.textContent = 'O‘yin tugadi · ' + win;
      ctx.setStatus(win, null);
    } else if (myTurn()) {
      bhint.innerHTML = '<b>Sizning navbatingiz</b> — sandiqni oching. Oltin yana yurish beradi, bomba navbatni oladi.';
      ctx.setStatus('Sizning navbatingiz', state.turn);
    } else {
      bhint.textContent = ctx.mode === 'bot' ? '🤖 Bot sandiq tanlayapti...' : '⏳ Raqib sandiq tanlayapti...';
      ctx.setStatus(ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati', state.turn);
    }
  }

  function floatText(idx, text, color) {
    const tile = tiles[idx];
    const sp = document.createElement('span');
    sp.className = 'float-txt';
    sp.textContent = text;
    sp.style.color = color;
    const rect = tile.getBoundingClientRect();
    const wrapRect = wrap.getBoundingClientRect();
    sp.style.left = `${rect.left - wrapRect.left + rect.width / 2 - 18}px`;
    sp.style.top = `${rect.top - wrapRect.top + 6}px`;
    wrap.appendChild(sp);
    setTimeout(() => sp.remove(), 950);
  }

  function finishIfNeeded() {
    if (!state.result) return;
    if (state.result === 'draw') ctx.finish('draw');
    else ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
  }

  function openTile(idx) {
    if (state.result || state.open[idx]) return;
    const seat = state.turn;
    const tile = state.tiles[idx];
    state.open[idx] = true;
    if (tile.t === 'gold') {
      state.scores[seat] += tile.v;
      floatText(idx, '+' + tile.v, '#ffd66b');
      // Oltin — navbat shu o‘yinchida qoladi
    } else if (tile.t === 'bomb') {
      state.scores[seat] = Math.max(0, state.scores[seat] - BOMB_PENALTY);
      floatText(idx, '-' + BOMB_PENALTY, '#ff6e7a');
      state.turn = 1 - seat;
    } else {
      floatText(idx, 'bo‘sh', '#9aa5b8');
      state.turn = 1 - seat;
    }
    if (goldLeft(state.tiles, state.open) === 0) {
      state.result = state.scores[0] > state.scores[1] ? 'p0' : state.scores[1] > state.scores[0] ? 'p1' : 'draw';
    }
    render(idx);
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function onTile(idx, e) {
    e.preventDefault();
    if (state.result) return;
    if (!myTurn()) { ctx.toast('Hozir raqibning navbati.'); return; }
    if (state.open[idx]) return;
    openTile(idx);
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1) return;
      const free = [];
      for (let i = 0; i < state.open.length; i += 1) if (!state.open[i]) free.push(i);
      if (!free.length) return;
      openTile(free[Math.floor(Math.random() * free.length)]);
    }, ctx.easy ? 900 : 700);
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
    },
  };
}
