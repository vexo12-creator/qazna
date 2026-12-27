// QAZNA Arena — ilova boshqaruvi: xonalar, random, bot, menyu, mukofot
import { GAMES, GAME_MAP, OUTCOME_SCORE } from './meta.js?v=6';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const menu = $('menu');
const modal = $('modal');
const toastEl = $('toast');
const topbar = $('topbar');
const titleEl = $('game-title');
const statusEl = $('game-status');
const playersEl = $('players');
const backBtn = $('back-btn');

const params = new URLSearchParams(location.search);
const EASY = params.get('easy') === '1';
const START_KEY = params.get('game');

const S = {
  token: '',
  uid: '',
  name: 'Siz',
  key: null,
  screen: 'lobby',
  mode: 'bot',
  room: null,
  seat: 0,
  names: ['Siz', 'Bot'],
  inst: null,
  mod: null,
  instReady: false,
  lastVersion: -1,
  pollTimer: null,
  pollBusy: false,
  waitTimer: null,
  pushChain: Promise.resolve(),
  ended: false,
  activeTurn: null,
  turn: 0,
  loading: false,
};

// ---------- API ----------
class ApiErr extends Error {
  constructor(msg, status) { super(msg); this.status = status; }
}
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiErr('Serverga ulanib bo‘lmadi. Internetni tekshiring.', 0);
  }
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) throw new ApiErr(data?.error || `Server xatosi (${res.status})`, res.status);
  return data;
}
const rpc = (fn, args = {}) => api('POST', '/api/rpc/' + fn, args);

function toast(msg, ms = 2100) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// ---------- Auth ----------
async function initAuth() {
  try { S.token = localStorage.getItem('qazna_token') || ''; } catch { S.token = ''; }
  if (!S.token) return;
  try {
    const me = await api('GET', '/api/me');
    S.uid = me?.profile?.uid || me?.uid || '';
    S.name = me?.profile?.displayName || me?.displayName || 'Siz';
  } catch {
    // token eskirgan bo‘lsa ham o‘yin ochiladi, lekin onlayn rejim ishlamaydi
  }
}

// ---------- Topbar ----------
function showTopbar(show) { topbar.classList.toggle('hidden', !show); }

function setStatus(text, turn) {
  statusEl.textContent = text || '';
  if (turn !== undefined) {
    S.activeTurn = turn;
    renderPlayers();
  }
}

function renderPlayers() {
  if (!playersEl) return;
  playersEl.innerHTML = '';
  if (S.screen === 'lobby' || S.screen === 'mode' || S.screen === 'key') {
    if (S.name) {
      const c = document.createElement('span');
      c.className = 'pchip me';
      c.textContent = S.name;
      playersEl.appendChild(c);
    }
    return;
  }
  S.names.forEach((nm, i) => {
    const c = document.createElement('span');
    c.className = 'pchip' + (i === S.seat && S.mode !== 'bot' ? ' me' : (S.mode === 'bot' && i === 0 ? ' me' : ''));
    if (S.activeTurn === i) c.classList.add('turn');
    c.textContent = nm || (i === 0 ? 'Host' : 'Raqib');
    playersEl.appendChild(c);
  });
}

// ---------- Menu rendering ----------
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clearStage() {
  if (S.inst) {
    try { S.inst.dispose(); } catch { /* ignore */ }
    S.inst = null;
  }
  S.mod = null;
  S.instReady = false;
  stage.innerHTML = '';
}

function stopPolling() {
  if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
  if (S.waitTimer) { clearInterval(S.waitTimer); S.waitTimer = null; }
  S.pollBusy = false;
}
function stopGame() {
  stopPolling();
  clearStage();
  S.mode = 'bot';
  S.room = null;
  S.ended = false;
  S.lastVersion = -1;
  S.pushChain = Promise.resolve();
  hideModal();
}

function showMenuScroll() {
  menu.classList.remove('hidden');
  menu.classList.add('scroll');
}
function hideMenu() {
  menu.classList.add('hidden');
  menu.innerHTML = '';
}

function showLobby() {
  stopGame();
  S.screen = 'lobby';
  S.key = null;
  showTopbar(false);
  showMenuScroll();
  menu.scrollTop = 0;
  renderPlayers();
  const cards = GAMES.map((g) => `
    <button class="gcard" data-game="${g.key}" style="--from:${g.from};--to:${g.to};">
      <div class="art"><span class="shine"></span><span class="emoji">${g.emoji}</span></div>
      <div class="info">
        <div class="nm">${esc(g.title)}</div>
        <div class="tg">${esc(g.tagline)}</div>
        <div class="tags">${g.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      </div>
    </button>`).join('');
  menu.innerHTML = `
    <div class="screen">
      <div class="screen-head">
        <div class="kicker">QAZNA Arena</div>
        <div class="big-title">O‘yinlar</div>
        <div class="sub">Har bir o‘yinda: bot bilan, do‘stingiz bilan kalit orqali yoki tasodifiy raqib bilan onlayn. G‘alaba uchun coin olasiz.</div>
      </div>
      <div class="grid">${cards}</div>
      <div class="sub" style="margin-top:16px;max-width:520px;">🎲 Tasodifiy o‘yinchi — kalit kiritmasdan, bir xil o‘yinni izlayotgan boshqa odam bilan juftlashasiz.</div>
    </div>`;
  menu.querySelectorAll('.gcard').forEach((el) => {
    el.addEventListener('click', () => showMode(el.dataset.game));
  });
}

function showMode(key) {
  const m = GAME_MAP[key];
  if (!m) { showLobby(); return; }
  stopGame();
  S.key = key;
  S.screen = 'mode';
  showTopbar(true);
  titleEl.textContent = m.emoji + ' ' + m.title;
  setStatus('Rejimni tanlang', null);
  renderPlayers();
  showMenuScroll();
  menu.scrollTop = 0;
  menu.innerHTML = `
    <div class="screen">
      <div class="mode-wrap">
        <div class="hero-card" style="--from:${m.from};--to:${m.to};">
          <div class="big-emoji">${m.emoji}</div>
          <h2>${esc(m.title)}</h2>
          <p>${esc(m.desc)}</p>
        </div>
        <button class="mode-btn" data-mode="bot">
          <span class="ico">🤖</span>
          <span><span class="ttl">Botga qarshi</span><br><span class="dsc">Kompyuterga qarshi o‘ynang — g‘alaba uchun coin olasiz</span></span>
          <span class="arrow">›</span>
        </button>
        <button class="mode-btn" data-mode="key">
          <span class="ico">🔑</span>
          <span><span class="ttl">Do‘st bilan (kalit)</span><br><span class="dsc">Xona kalitini do‘stingizga bering — u shu kalit bilan kiradi</span></span>
          <span class="arrow">›</span>
        </button>
        <button class="mode-btn" data-mode="random">
          <span class="ico">🎲</span>
          <span><span class="ttl">Tasodifiy o‘yinchi</span><br><span class="dsc">Onlayn kutayotgan boshqa o‘yinchi bilan avtomatik juftlashing</span></span>
          <span class="arrow">›</span>
        </button>
        <div class="sub" style="text-align:center;margin-top:4px;">G‘alaba = 600 ball · durang = 150 ball · mag‘lubiyat = 0</div>
      </div>
    </div>`;
  menu.querySelectorAll('.mode-btn').forEach((el) => {
    el.addEventListener('click', () => {
      const mode = el.dataset.mode;
      if (mode === 'bot') startBot(key);
      else if (mode === 'key') showKeyMenu(key);
      else startRandom(key);
    });
  });
}

function showKeyMenu(key) {
  const m = GAME_MAP[key];
  S.screen = 'key';
  showTopbar(true);
  titleEl.textContent = m.emoji + ' ' + m.title;
  setStatus('Kalit orqali o‘yin', null);
  renderPlayers();
  showMenuScroll();
  menu.scrollTop = 0;
  menu.innerHTML = `
    <div class="screen">
      <div class="panel">
        <button class="back-link" id="key-back">‹ Rejim tanlash</button>
        <h3>Do‘stingiz bilan o‘ynash</h3>
        <p>Xona yaratib kalitni do‘stingizga yuboring. Do‘stingiz shu kalitni kiritib xonangizga qo‘shiladi.</p>
        <button class="btn" id="create-room" style="width:100%;">🔑 Xona yaratish</button>
      </div>
      <div class="panel" style="margin-top:12px;">
        <div class="divider">yoki</div>
        <h3>Kalit bilan kirish</h3>
        <p>Do‘stingiz bergan 5 belgili kalitni kiriting.</p>
        <input class="key-input" id="join-code" maxlength="5" autocomplete="off" autocapitalize="characters" placeholder="KALIT" />
        <div class="err" id="key-err"></div>
        <button class="btn ghost" id="join-room" style="width:100%;">Xonaga qo‘shilish</button>
      </div>
    </div>`;
  $('key-back').onclick = () => showMode(key);
  $('create-room').onclick = async () => {
    if (key !== 'mafia') { createRoom(key, 'key'); return; }
    const btn = $('create-room');
    btn.disabled = true;
    $('key-err').textContent = '';
    try {
      const room = await rpc('mafia_create', { p_mode: 'key' });
      startMafia(room);
    } catch (e) {
      $('key-err').textContent = e.message || 'Xona yaratib bo‘lmadi.';
      btn.disabled = false;
    }
  };
  const input = $('join-code');
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('join-room').click(); });
  $('join-room').onclick = async () => {
    const code = input.value.trim().toUpperCase();
    if (code.length < 4) { $('key-err').textContent = 'Kalitni to‘liq kiriting.'; return; }
    const btn = $('join-room');
    btn.disabled = true;
    $('key-err').textContent = '';
    try {
      const room = await rpc(key === 'mafia' ? 'mafia_join' : 'arena_join', { p_code: code });
      if (key === 'mafia') { startMafia(room); return; }
      if (room.seat === 0 && room.status === 'waiting') showWaiting(room);
      else startMultiplayer(room);
    } catch (e) {
      $('key-err').textContent = e.message || 'Xonaga kirib bo‘lmadi.';
      btn.disabled = false;
    }
  };
}

// ---------- Waiting / random ----------
function showWaiting(room) {
  stopPolling();
  S.room = room;
  S.key = room.game;
  S.screen = 'waiting';
  S.mode = room.mode;
  S.seat = 0;
  const m = GAME_MAP[room.game];
  showTopbar(true);
  titleEl.textContent = m.emoji + ' ' + m.title;
  renderPlayers();
  showMenuScroll();
  menu.scrollTop = 0;
  if (room.mode === 'random') {
    setStatus('Raqib qidirilmoqda...', null);
    menu.innerHTML = `
      <div class="screen">
        <div class="panel" style="text-align:center;">
          <button class="back-link" id="wait-back">‹ Bekor qilish</button>
          <div class="spinner"></div>
          <h3 style="margin-top:12px;">Tasodifiy o‘yinchi qidirilmoqda...</h3>
          <p style="margin-top:6px;"><span class="pulse-dot"></span>${esc(m.title)} o‘ynayotgan boshqa odam topilsa, o‘yin darhol boshlanadi.</p>
          <div class="multi-check" style="margin-top:8px;">Xona: <b style="color:#E7B94D;font-family:monospace;letter-spacing:.12em;">${esc(room.code)}</b></div>
          <div class="err" id="wait-err"></div>
        </div>
      </div>`;
  } else {
    setStatus('Do‘stingiz kutilmoqda...', null);
    menu.innerHTML = `
      <div class="screen">
        <div class="panel" style="text-align:center;">
          <button class="back-link" id="wait-back">‹ Bekor qilish</button>
          <div class="kicker">Xona kaliti</div>
          <div class="code-box"><span class="code" id="room-code">${esc(room.code)}</span></div>
          <button class="btn small ghost" id="copy-code" style="margin-top:8px;">📋 Kalitni nusxalash</button>
          <p style="margin-top:14px;"><span class="pulse-dot"></span>Do‘stingiz kalitni kiritishini kutmoqdamiz...</p>
          <p style="font-size:11px;color:#6f7b90;">Do‘stingiz shu o‘yinda “Do‘st bilan (kalit)” → “Kalit bilan kirish” bo‘limiga kalitni kiritadi.</p>
          <div class="err" id="wait-err"></div>
        </div>
      </div>`;
    const copyBtn = $('copy-code');
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(room.code);
        toast('Kalit nusxalandi: ' + room.code);
      } catch {
        toast('Kalit: ' + room.code, 3000);
      }
    };
  }
  $('wait-back').onclick = () => cancelWaiting();
  let ticks = 0;
  S.waitTimer = setInterval(async () => {
    if (!S.room || S.screen !== 'waiting') return;
    ticks += 1;
    try {
      const r = await rpc('arena_state', { p_code: S.room.code });
      if (r.status === 'playing' && r.guestId) {
        clearInterval(S.waitTimer); S.waitTimer = null;
        startMultiplayer(r);
      } else if (r.status === 'done') {
        clearInterval(S.waitTimer); S.waitTimer = null;
        toast('Xona yopildi. Boshqa o‘yinchi topilmadi.');
        showMode(S.key);
      }
    } catch (e) {
      if (e.status && /topilmadi|yopilgan/.test(e.message || '')) {
        clearInterval(S.waitTimer); S.waitTimer = null;
        showMode(S.key);
      }
    }
  }, room.mode === 'random' ? 900 : 800);
}

async function cancelWaiting() {
  const room = S.room;
  stopPolling();
  S.room = null;
  if (room) { try { await rpc('arena_leave', { p_code: room.code }); } catch { /* ignore */ } }
  showMode(S.key || room?.game || 'xo');
}

async function createRoom(key, mode) {
  stopPolling();
  S.key = key;
  showTopbar(true);
  titleEl.textContent = GAME_MAP[key].emoji + ' ' + GAME_MAP[key].title;
  setStatus(mode === 'random' ? 'Qidirilmoqda...' : 'Xona yaratilmoqda...', null);
  try {
    const room = mode === 'random' ? await rpc('arena_random', { p_game: key }) : await rpc('arena_create', { p_game: key, p_mode: 'key' });
    if (room.status === 'playing') startMultiplayer(room);
    else showWaiting(room);
  } catch (e) {
    toast(e.message || 'Xona yaratib bo‘lmadi.');
    if (mode === 'random') showMode(key);
  }
}
async function startRandom(key) {
  if (key !== 'mafia') { createRoom(key, 'random'); return; }
  stopPolling();
  S.key = key;
  showTopbar(true);
  titleEl.textContent = GAME_MAP[key].emoji + ' ' + GAME_MAP[key].title;
  setStatus('Tasodifiy xona qidirilmoqda...', null);
  try {
    const room = await rpc('mafia_random', {});
    startMafia(room);
  } catch (e) {
    toast(e.message || 'Xona topib bo‘lmadi.');
    showMode(key);
  }
}

// ---------- Mafia 3D (6+ o‘yinchi) ----------
async function startMafia(room) {
  stopPolling();
  clearStage();
  S.room = { code: room.code, game: 'mafia' };
  S.key = 'mafia';
  S.mode = room.mode === 'random' ? 'random' : 'key';
  S.seat = 0;
  S.names = [];
  S.screen = 'playing';
  S.ended = false;
  S.instReady = true;
  S.lastVersion = Number(room.version) || 0;
  setupTopbarForGame();
  setStatus('Mafia 3D', null);
  try {
    const mod = await loadMod('mafia');
    if (!S.room || S.room.code !== room.code || S.screen !== 'playing') return;
    S.mod = mod;
    const ctx = makeCtx();
    ctx.initialRoom = room;
    const inst = mod.mount(ctx, room);
    S.inst = inst;
  } catch (e) {
    console.error(e);
    stage.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;padding:24px;text-align:center;"><div style="font-size:38px;">⚠️</div><div style="font-weight:800;">O‘yin yuklanmadi</div><div style="font-size:12px;color:#9aa5b8;">${esc(e?.message || 'Xatolik')}</div><button class="btn small" onclick="location.reload()">Qayta yuklash</button></div>`;
  }
}

// ---------- Game lifecycle ----------
function makeCtx() {
  return {
    root: stage,
    mode: S.mode,
    seat: S.seat,
    names: S.names.slice(),
    myName: S.name,
    uid: S.uid,
    easy: EASY,
    assetBase: './',
    push: (state, turn) => pushState(state, turn),
    finish: (outcome) => finishGame(outcome),
    setStatus: (text, turn) => setStatus(text, turn),
    toast,
    rpc,
    roomCode: S.room?.code || '',
  };
}

function setupTopbarForGame() {
  showTopbar(true);
  hideMenu();
  hideModal();
  const m = GAME_MAP[S.key];
  titleEl.textContent = m.emoji + ' ' + m.title;
  renderPlayers();
  S.activeTurn = 0;
  renderPlayers();
}

async function loadMod(key) {
  return import('./games/' + key + '.js?v=6');
}

async function startBot(key) {
  stopGame();
  S.key = key;
  S.mode = 'bot';
  S.seat = 0;
  S.names = [S.name || 'Siz', 'Bot'];
  S.screen = 'playing';
  S.ended = false;
  setupTopbarForGame();
  setStatus('Yuklanmoqda...', null);
  try {
    const mod = await loadMod(key);
    if (S.key !== key || S.mode !== 'bot' || S.screen !== 'playing') return;
    S.mod = mod;
    const ctx = makeCtx();
    const initState = mod.init(ctx);
    const inst = mod.mount(ctx, initState);
    S.inst = inst;
    S.instReady = true;
  } catch (e) {
    console.error(e);
    stage.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;padding:24px;text-align:center;"><div style="font-size:38px;">⚠️</div><div style="font-weight:800;">O‘yin yuklanmadi</div><div style="font-size:12px;color:#9aa5b8;">${esc(e?.message || 'Xatolik')}</div><button class="btn small" onclick="location.reload()">Qayta yuklash</button></div>`;
  }
}

async function startMultiplayer(room) {
  stopPolling();
  clearStage();
  S.room = room;
  S.key = room.game;
  S.mode = room.mode;
  S.seat = room.seat === 1 ? 1 : 0;
  S.names = [room.hostName || 'Host', room.guestName || 'Raqib'];
  S.screen = 'playing';
  S.ended = false;
  S.instReady = false;
  S.lastVersion = Number(room.version) || 0;
  S.activeTurn = 0;
  setupTopbarForGame();
  setStatus(S.seat === 0 ? 'O‘yin boshlanmoqda...' : 'Raqibga ulanmoqda...', null);
  try {
    const mod = await loadMod(room.game);
    if (S.room !== room || S.screen !== 'playing') return;
    S.mod = mod;
    const ctx = makeCtx();
    if (S.seat === 0) {
      const initState = mod.init(ctx);
      const inst = mod.mount(ctx, initState);
      S.inst = inst;
      S.instReady = true;
      await pushState(initState, 0);
    }
    // Pollingni boshlaymiz
    stopPolling();
    const interval = S.inst?.pollMs || 450;
    S.pollTimer = setInterval(pollTick, interval);
    pollTick();
  } catch (e) {
    console.error(e);
    stage.innerHTML = `<div style="position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;padding:24px;text-align:center;"><div style="font-size:38px;">⚠️</div><div style="font-weight:800;">O‘yin yuklanmadi</div><div style="font-size:12px;color:#9aa5b8;">${esc(e?.message || 'Xatolik')}</div><button class="btn small" onclick="location.reload()">Qayta yuklash</button></div>`;
  }
}

function pushState(state, turn) {
  if (S.mode === 'bot' || !S.room) return Promise.resolve();
  const code = S.room.code;
  S.pushChain = S.pushChain.then(async () => {
    if (!S.room || S.room.code !== code) return;
    try {
      const r = await rpc('arena_move', { p_code: code, p_state: state, p_turn: turn === 1 ? 1 : 0 });
      if (r && typeof r.version === 'number' && r.version > S.lastVersion) S.lastVersion = r.version;
    } catch (e) {
      if (e.status && /topilmadi|faol emas|a’zosi/.test(e.message || '')) {
        onOpponentLeft();
      } else {
        toast(e.message || 'Yuborishda xatolik.');
      }
    }
  }).catch(() => undefined);
  return S.pushChain;
}

async function pollTick() {
  if (S.pollBusy || !S.room || S.mode === 'bot' || S.ended) return;
  S.pollBusy = true;
  try {
    const r = await rpc('arena_state', { p_code: S.room.code });
    if (S.ended || !S.room) return;
    if (r.status === 'done') { onOpponentLeft(); return; }
    if (r.status !== 'playing') return;
    if (r.version !== S.lastVersion) {
      S.lastVersion = r.version;
      S.room.version = r.version;
      if (r.lastBy !== S.uid) {
        if (!S.instReady) {
          const mod = S.mod || await loadMod(S.key);
          S.mod = mod;
          S.room = { ...S.room, ...r };
          S.names = [r.hostName || 'Host', r.guestName || 'Raqib'];
          renderPlayers();
          const ctx = makeCtx();
          const inst = mod.mount(ctx, r.state);
          S.inst = inst;
          S.instReady = true;
          // Polling oralig‘ini o‘yin talab qilgan qiymatga o‘tkazamiz
          if (inst?.pollMs && S.pollTimer) {
            clearInterval(S.pollTimer);
            S.pollTimer = setInterval(pollTick, inst.pollMs);
          }
        } else if (S.inst) {
          try { S.inst.onRemote(r.state, r.turn); } catch (e) { console.error(e); }
        }
      }
    }
  } catch (e) {
    if (S.ended) return;
    if (e.status && /topilmadi|yopilgan|a’zosi/.test(e.message || '')) onOpponentLeft();
  } finally {
    S.pollBusy = false;
  }
}

function onOpponentLeft() {
  if (S.ended) return;
  S.ended = true;
  stopPolling();
  const key = S.key;
  if (S.inst) { try { S.inst.dispose(); } catch { /* ignore */ } S.inst = null; }
  stage.innerHTML = '';
  showModal({
    emoji: '🚪',
    title: 'Raqib chiqib ketdi',
    titleClass: '',
    sub: 'Xona yopildi. Boshqa o‘yinchi izlashingiz yoki bot bilan o‘ynashingiz mumkin.',
    actions: [
      { label: '🤖 Bot bilan', cls: 'btn', fn: () => { hideModal(); startBot(key); } },
      { label: 'Menyuga', cls: 'btn ghost', fn: () => { hideModal(); showLobby(); } },
    ],
  });
}

function finishGame(outcome) {
  if (S.ended) return;
  S.ended = true;
  stopPolling();
  const key = S.key;
  const score = OUTCOME_SCORE[outcome] ?? 0;
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'qazna-game', type: 'end', score }, '*');
    }
  } catch { /* ignore */ }
  const titles = { win: ["G‘alaba! 🏆", 'win', 'Siz raqibingizni yutdingiz!'], draw: ['Durang 🤝', 'draw', 'Kuchlar teng bo‘ldi.'], lose: ['Mag‘lubiyat 😔', 'lose', 'Keyingi safar albatta g‘alaba qozonasiz!'] };
  const [title, cls, sub] = titles[outcome] || titles.lose;
  const embedded = window.parent && window.parent !== window;
  const [a, b] = S.names;
  const subText = key === 'mafia' ? `${sub}${embedded ? '' : `<br><span style="color:#E7B94D;font-weight:700;">+${score} ball</span>`}`
    : `${esc(a)} ${S.mode === 'bot' && S.seat === 0 ? '' : 'vs'} ${esc(b)}<br>${sub}${embedded ? '' : `<br><span style="color:#E7B94D;font-weight:700;">+${score} ball</span>`}`;
  showModal({
    emoji: outcome === 'win' ? '🏆' : outcome === 'draw' ? '🤝' : '💔',
    title, titleClass: cls,
    sub: subText,
    actions: [
      { label: '🔁 Yana o‘ynash', cls: 'btn', fn: () => { hideModal(); showMode(key); } },
      { label: 'Boshqa o‘yinlar', cls: 'btn ghost', fn: () => { hideModal(); showLobby(); } },
    ],
  });
}

// ---------- Modal ----------
function hideModal() {
  modal.classList.add('hidden');
  modal.innerHTML = '';
}
function showModal({ emoji, title, titleClass = '', sub = '', actions = [] }) {
  modal.innerHTML = `
    <div class="modal-card">
      <div class="modal-emoji">${emoji}</div>
      <div class="modal-title ${titleClass}">${title}</div>
      <div class="modal-sub">${sub}</div>
      <div class="modal-actions"></div>
    </div>`;
  const row = modal.querySelector('.modal-actions');
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = a.cls || 'btn';
    b.textContent = a.label;
    b.onclick = a.fn;
    row.appendChild(b);
  }
  modal.classList.remove('hidden');
}

// ---------- Back button ----------
backBtn.addEventListener('click', async () => {
  if (S.screen === 'mode') showLobby();
  else if (S.screen === 'key') showMode(S.key);
  else if (S.screen === 'waiting') cancelWaiting();
  else if (S.screen === 'playing') {
    const room = S.room;
    const key = S.key;
    stopGame();
    if (room) { try { await rpc(key === 'mafia' ? 'mafia_leave' : 'arena_leave', { p_code: room.code }); } catch { /* ignore */ } }
    S.key = key;
    showMode(key);
  }
});

// ---------- Start ----------
(async function boot() {
  await initAuth();
  if (START_KEY && GAME_MAP[START_KEY]) showMode(START_KEY);
  else showLobby();
  // Brauzer "orqaga" tugmasi uchun
  window.addEventListener('popstate', () => {
    if (S.screen === 'playing' || S.screen === 'waiting') backBtn.click();
    else if (S.screen !== 'lobby') showLobby();
  });
  try { history.replaceState({ arena: true }, ''); } catch { /* ignore */ }
})();
