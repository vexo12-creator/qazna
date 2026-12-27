// Mafia 3D — 6+ o‘yinchi, klassik Mafia qoidalari, avtomatik moderator, ovozli chat
import { createMafiaScene, randomLook, normalizeLook, LOOK_PALETTE } from './mafia3d.js?v=6';

const DAY_MS = 60000;
const VOTE_MS = 30000;
const NIGHT_MS = 30000;

const ROLE_META = {
  mafia: {
    icon: '🕶️', name: 'Mafia (Qotil)', color: '#c8323c',
    desc: 'Tunda bir kishini o‘ldirasiz. Kunduzi o‘zingizni tinch aholi qilib ko‘rsatasiz. Maqsad — shaharni egallash.',
  },
  doctor: {
    icon: '🩺', name: 'Doktor', color: '#2f9e6e',
    desc: 'Har tunda bir kishini davolaysiz. Mafia o‘sha kishini tanlagan bo‘lsa, u tirik qoladi.',
  },
  commish: {
    icon: '🔍', name: 'Komissar', color: '#3a7bd5',
    desc: 'Har tunda bir kishini tekshirasiz va uning mafia yoki tinch aholi ekanini bilib olasiz.',
  },
  civil: {
    icon: '👤', name: 'Tinch aholi', color: '#b08a4a',
    desc: 'Maxsus kuchingiz yo‘q. Muhokama qilib, mafiani ovoz berish orqali toping.',
  },
};

const BOT_NAMES = ['Alisher', 'Kamola', 'Rustam', 'Dilnoza', 'Bekzod', 'Shahzoda', 'Jasur', 'Malika', 'Otabek', 'Nilufar'];
const BOT_CHAT = ['Menimcha, hamma jim o‘tirgan odamga qarang.', 'Kechagi tun juda g‘alati bo‘ldi.', 'Men tinch ahkoliman, ishoning.', 'Kimdir juda shubhali gapiryapti...', 'Ovoz berishda adashmang, do‘stlar.', 'Menga Komissar tekshiruv qilgandek tuyuldi.'];

function blankState() {
  return {
    status: 'waiting', day: 0, phaseEnds: 0, players: [], votes: {}, night: {},
    roles: {}, reports: {}, reveal: null, chat: [], log: [], signals: [], sigSeq: 0,
    winner: null, lastNight: null, hostId: '',
  };
}

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function clampPos(x, z) {
  let nx = Number(x) || 0; let nz = Number(z) || 0;
  const r = Math.hypot(nx, nz);
  if (r > 12) { nx *= 12 / r; nz *= 12 / r; }
  return { x: Math.round(nx * 100) / 100, z: Math.round(nz * 100) / 100 };
}

const CSS = `
.mf-root { position:absolute; inset:0; overflow:hidden; pointer-events:none; font-family: inherit; color:#f2f4f8;
  --gold:#e7b94d; --panel:rgba(12,16,26,.82); --line:rgba(255,255,255,.12); }
.mf-root * { box-sizing:border-box; }
.mf-top { position:absolute; top:56px; left:50%; transform:translateX(-50%); display:flex; flex-direction:column; align-items:center; gap:4px; max-width:min(70vw, 460px); text-align:center; }
.mf-phase { display:flex; align-items:center; gap:7px; background:var(--panel); border:1px solid var(--line); border-radius:999px; padding:5px 14px; font-size:13px; font-weight:800; letter-spacing:.02em; backdrop-filter: blur(6px); box-shadow:0 6px 18px rgba(0,0,0,.35); }
.mf-phase b { color:var(--gold); }
.mf-phase #mf-timer { font-variant-numeric:tabular-nums; background:rgba(255,255,255,.1); border-radius:999px; padding:1px 8px; font-size:12px; }
.mf-phase #mf-timer:empty { display:none; }
.mf-sys { font-size:11px; color:#c9d2e2; text-shadow:0 1px 4px rgba(0,0,0,.9); max-width:460px; line-height:1.35; }
.mf-code { position:absolute; top:54px; right:10px; display:flex; align-items:center; gap:6px; background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:4px 6px 4px 10px; font-size:12px; pointer-events:auto; }
.mf-code b { font-family: ui-monospace, monospace; letter-spacing:.12em; color:var(--gold); font-size:13px; }
.mf-code.hidden { display:none; }
.mf-actions { position:absolute; top:92px; right:10px; display:flex; flex-direction:column; align-items:flex-end; gap:6px; pointer-events:auto; }
.mf-mini { background:var(--panel); color:#f2f4f8; border:1px solid var(--line); border-radius:9px; padding:5px 9px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit; }
.mf-mini:active { transform:scale(.96); }
.mf-mini.on { border-color:#4bd07a; color:#8ff0ae; }
.mf-mini:disabled { opacity:.5; cursor:default; }
.mf-labels { position:absolute; inset:0; pointer-events:none; overflow:hidden; }
.mf-label { position:absolute; transform:translate(-50%,-100%); background:rgba(8,11,18,.78); border:1px solid rgba(255,255,255,.16); border-radius:999px; padding:2px 9px; font-size:11px; font-weight:700; white-space:nowrap; text-shadow:0 1px 2px #000; }
.mf-label.me { border-color:var(--gold); color:#ffe6a6; }
.mf-label.mate { border-color:#e05660; color:#ffb3b8; }
.mf-label.dead { opacity:.55; text-decoration:line-through; }
.mf-role { position:absolute; left:10px; top:56px; max-width:min(44vw, 300px); pointer-events:none; }
.mf-rolecard { display:flex; gap:9px; background:var(--panel); border:1px solid var(--line); border-left:4px solid var(--rc, var(--gold)); border-radius:12px; padding:8px 10px; backdrop-filter: blur(6px); box-shadow:0 8px 22px rgba(0,0,0,.4); }
.mf-role-ico { font-size:24px; line-height:1; margin-top:2px; }
.mf-role-name { font-size:13px; font-weight:800; color:var(--rc, var(--gold)); }
.mf-role-desc { font-size:11px; color:#c5cedd; line-height:1.35; margin-top:2px; }
.mf-team { font-size:11px; color:#ffb3b8; margin-top:4px; }
.mf-reports { font-size:11px; margin-top:5px; line-height:1.5; border-top:1px solid var(--line); padding-top:4px; }
.mf-dead { font-size:11px; color:#ff8a8a; margin-top:4px; font-weight:700; }
.mf-log { position:absolute; left:10px; top:50%; transform:translateY(-50%); max-width:min(40vw, 280px); display:flex; flex-direction:column; gap:4px; align-items:flex-start; }
.mf-logline { font-size:11px; background:rgba(8,11,18,.62); border-radius:8px; padding:3px 8px; color:#c9d2e2; line-height:1.35; }
.mf-logline.death { color:#ff9a9a; } .mf-logline.vote { color:#ffd98a; } .mf-logline.win { color:#8ff0ae; font-weight:700; }
.mf-panel { position:absolute; left:50%; bottom:92px; transform:translateX(-50%); width:min(92vw, 560px); pointer-events:auto; }
.mf-pcard { background:var(--panel); border:1px solid var(--line); border-radius:14px; padding:10px 12px; backdrop-filter: blur(8px); box-shadow:0 12px 30px rgba(0,0,0,.45); }
.mf-ptitle { font-size:13px; font-weight:800; color:var(--gold); margin-bottom:5px; display:flex; align-items:center; gap:6px; justify-content:space-between; }
.mf-phint { font-size:11.5px; color:#c5cedd; line-height:1.4; }
.mf-btns { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.mf-pbtn { background:linear-gradient(180deg,#27324a,#1a2236); color:#f2f4f8; border:1px solid rgba(255,255,255,.16); border-radius:9px; padding:7px 11px; font-size:12px; font-weight:700; cursor:pointer; font-family:inherit; display:flex; align-items:center; gap:6px; }
.mf-pbtn:hover { border-color:var(--gold); }
.mf-pbtn:active { transform:scale(.97); }
.mf-pbtn.primary { background:linear-gradient(180deg,#c4922f,#9a6f1c); color:#1a1204; border-color:#e7b94d; }
.mf-pbtn.danger { background:linear-gradient(180deg,#8a2630,#5e1720); border-color:#c8323c; }
.mf-pbtn.sel { border-color:var(--gold); background:linear-gradient(180deg,#3c4a6a,#25304a); }
.mf-pbtn:disabled { opacity:.55; cursor:default; }
.mf-plist { display:flex; flex-wrap:wrap; gap:5px; margin-top:6px; }
.mf-pchip { font-size:11px; background:rgba(255,255,255,.07); border:1px solid var(--line); border-radius:999px; padding:2px 8px; }
.mf-pchip.host { border-color:var(--gold); color:#ffe6a6; }
.mf-pchip.dead { opacity:.5; text-decoration:line-through; }
.mf-pchip.me { border-color:#6ea8ff; color:#bcd4ff; }
.mf-chat { position:absolute; left:10px; bottom:10px; width:min(46vw, 290px); pointer-events:auto; display:flex; flex-direction:column; gap:4px; }
.mf-chat-list { display:flex; flex-direction:column; gap:3px; max-height:92px; overflow:hidden; justify-content:flex-end; }
.mf-chatmsg { font-size:11.5px; background:rgba(8,11,18,.66); border-radius:8px; padding:3px 8px; line-height:1.35; width:fit-content; max-width:100%; word-break:break-word; }
.mf-chatmsg b { color:var(--gold); font-weight:700; }
.mf-chat-row { display:flex; gap:4px; }
.mf-chat-row input { flex:1; min-width:0; background:rgba(8,11,18,.82); border:1px solid var(--line); border-radius:9px; color:#f2f4f8; font-size:12px; padding:7px 9px; font-family:inherit; outline:none; }
.mf-chat-row input:focus { border-color:var(--gold); }
.mf-chat-row button { background:rgba(8,11,18,.82); color:var(--gold); border:1px solid var(--line); border-radius:9px; padding:0 10px; font-size:14px; cursor:pointer; }
.mf-chat-row.hidden { display:none; }
.mf-talk { position:absolute; right:10px; bottom:10px; pointer-events:auto; background:linear-gradient(180deg,#27324a,#1a2236); border:1px solid var(--line); border-radius:12px; padding:10px 12px; font-size:12px; color:#c5cedd; user-select:none; -webkit-user-select:none; touch-action:none; }
.mf-talk b { color:#8ff0ae; }
.mf-talk.on { background:linear-gradient(180deg,#1f6b40,#124226); border-color:#4bd07a; color:#dfffe9; }
.mf-talk.hidden { display:none; }
.mf-dpad { position:absolute; left:10px; bottom:150px; display:none; grid-template-columns:repeat(3, 44px); grid-template-rows:repeat(2, 44px); gap:4px; pointer-events:auto; }
.mf-dpad button { background:rgba(12,16,26,.72); border:1px solid var(--line); color:#f2f4f8; border-radius:10px; font-size:16px; touch-action:none; user-select:none; -webkit-user-select:none; }
.mf-dpad button:active { background:rgba(60,74,106,.9); }
.mf-dpad [data-dir="up"] { grid-column:2; grid-row:1; }
.mf-dpad [data-dir="left"] { grid-column:1; grid-row:2; }
.mf-dpad [data-dir="down"] { grid-column:2; grid-row:2; }
.mf-dpad [data-dir="right"] { grid-column:3; grid-row:2; }
@media (hover:none) and (pointer:coarse) { .mf-dpad { display:grid; } .mf-chat { width:min(58vw, 300px); bottom:10px; } .mf-panel { bottom:150px; } .mf-talk { bottom:70px; } }
.mf-custom { position:absolute; inset:0; background:rgba(4,6,12,.72); display:flex; align-items:center; justify-content:center; pointer-events:auto; z-index:5; }
.mf-custom.hidden { display:none; }
.mf-cmodal { width:min(92vw, 420px); max-height:88vh; overflow:auto; background:#101624; border:1px solid var(--line); border-radius:16px; padding:14px; box-shadow:0 20px 50px rgba(0,0,0,.6); }
.mf-cmodal h3 { margin:0 0 8px; font-size:15px; color:var(--gold); }
.mf-crow { margin-top:10px; }
.mf-crow .lbl { font-size:11.5px; color:#c5cedd; margin-bottom:4px; font-weight:700; }
.mf-swatches { display:flex; flex-wrap:wrap; gap:6px; }
.mf-sw { width:28px; height:28px; border-radius:50%; border:2px solid rgba(255,255,255,.2); cursor:pointer; }
.mf-sw.on { border-color:var(--gold); box-shadow:0 0 0 3px rgba(231,185,77,.35); }
.mf-cbtns { display:flex; gap:8px; justify-content:flex-end; margin-top:14px; }
@media (max-width:560px) {
  .mf-role { max-width:56vw; top:98px; } .mf-actions { top:120px; } .mf-code { top:56px; } .mf-role-desc { display:none; } .mf-log { display:none; }
  .mf-chat { width:min(52vw, 250px); } .mf-actions { top:44px; } .mf-label { font-size:10px; padding:1px 7px; }
  .mf-panel { bottom:86px; }
}
`;

function loadLook() {
  try {
    const raw = localStorage.getItem('qazna_mafia_look');
    if (raw) return normalizeLook(JSON.parse(raw));
  } catch { /* ignore */ }
  return randomLook();
}

function saveLook(look) {
  try { localStorage.setItem('qazna_mafia_look', JSON.stringify(look)); } catch { /* ignore */ }
}

export function init() { return null; }

export function mount(ctx, initial) {
  const net = ctx.mode !== 'bot';
  const myId = net ? String(ctx.uid || '') : 'me';
  const isHost = net ? !!(initial && initial.isHost) : true;
  const roomCode = net ? String(initial?.code || ctx.roomCode || '') : '';
  const roomMode = initial?.mode || ctx.mode || 'bot';
  const myName = String(ctx.myName || 'Siz').slice(0, 24);
  const easy = !!ctx.easy;
  const rpc = ctx.rpc;

  let state = blankState();
  let you = { uid: myId, role: '', mafiaTeam: [] };
  let disposed = false;
  let ended = false;
  let closed = false;
  let lastSeq = 0;
  let dirty = false;
  let pushing = false;
  let pushTimer = null;
  let lastSig = '';
  let lastChatSig = '';
  let lastSignalSeen = 0;
  let botVotes = {};
  let myVote = null;
  let myNight = null;
  let myLook = loadLook();
  let local = null;
  let playersInit = false;
  let lastPhaseKey = '';

  // ---------- DOM ----------
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.className = 'mf-root';
  root.innerHTML = `
    <div class="mf-view" style="position:absolute;inset:0;"></div>
    <div class="mf-labels" id="mf-labels"></div>
    <div class="mf-top">
      <div class="mf-phase"><span id="mf-phase-ico">🌙</span><b id="mf-phase">Kutish</b><span id="mf-timer"></span></div>
      <div class="mf-sys" id="mf-sys"></div>
    </div>
    <div class="mf-role" id="mf-role"></div>
    <div class="mf-code hidden" id="mf-code"><b id="mf-code-val"></b><button class="mf-mini" data-act="copy">📋</button></div>
    <div class="mf-actions">
      <button class="mf-mini" data-act="custom">🎨 Personaj</button>
      <button class="mf-mini" data-act="voice" id="mf-voice-btn">🎤 Ovoz</button>
    </div>
    <div class="mf-log" id="mf-log"></div>
    <div class="mf-panel" id="mf-panel"></div>
    <div class="mf-chat" id="mf-chat">
      <div class="mf-chat-list" id="mf-chat-list"></div>
      <div class="mf-chat-row" id="mf-chat-row"><input id="mf-chat-in" maxlength="120" placeholder="Xabar yozing..." autocomplete="off" /><button id="mf-chat-send">➤</button></div>
    </div>
    <div class="mf-talk hidden" id="mf-talk">🎙️ <b>Gapirish</b> — ushlab turing (V)</div>
    <div class="mf-dpad" id="mf-dpad">
      <button data-dir="up">▲</button><button data-dir="left">◀</button><button data-dir="down">▼</button><button data-dir="right">▶</button>
    </div>
    <div class="mf-custom hidden" id="mf-custom"></div>`;
  ctx.root.appendChild(root);

  const $ = (id) => root.querySelector('#' + id);
  const viewEl = root.querySelector('.mf-view');
  const labelsEl = $('mf-labels');
  const phaseIcoEl = $('mf-phase-ico');
  const phaseEl = $('mf-phase');
  const timerEl = $('mf-timer');
  const sysEl = $('mf-sys');
  const roleEl = $('mf-role');
  const codeEl = $('mf-code');
  const codeValEl = $('mf-code-val');
  const voiceBtn = $('mf-voice-btn');
  const logEl = $('mf-log');
  const panelEl = $('mf-panel');
  const chatListEl = $('mf-chat-list');
  const chatRowEl = $('mf-chat-row');
  const chatInEl = $('mf-chat-in');
  const talkEl = $('mf-talk');
  const customEl = $('mf-custom');

  const sc = createMafiaScene(viewEl);
  sc.setLocalId(myId);
  try { ctx.setStatus('Mafia 3D — 6+ o‘yinchi', null); } catch { /* ignore */ }

  // ---------- Yordamchilar ----------
  const playerById = (id) => (state.players || []).find((p) => p.id === id);
  const mePlayer = () => playerById(myId);
  function myRole() {
    if (net && !isHost) return you.role || '';
    return (state.roles && state.roles[myId]) || you.role || '';
  }
  function mafiaMateIds() {
    const role = myRole();
    if (role !== 'mafia') return [];
    if (!net || isHost) return Object.keys(state.roles || {}).filter((id) => state.roles[id] === 'mafia');
    return you.mafiaTeam || [];
  }
  function pushLog(text, kind = 'sys') {
    if (!state.log) state.log = [];
    state.log.push({ t: Date.now(), text, kind });
    if (state.log.length > 24) state.log = state.log.slice(-24);
  }
  function pushChat(uid, raw) {
    const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text) return;
    const p = playerById(uid);
    if (!state.chat) state.chat = [];
    state.chat.push({ uid, name: p ? p.name : 'O‘yinchi', text, t: Date.now() });
    if (state.chat.length > 40) state.chat = state.chat.slice(-40);
    // botlar vaqti-vaqtiyla javob beradi
    if (!net || isHost) maybeBotChat();
  }
  function maybeBotChat() {
    if (state.status !== 'day' && state.status !== 'vote') return;
    const bots = (state.players || []).filter((p) => p.bot && p.alive);
    if (!bots.length || Math.random() > 0.3) return;
    const b = bots[Math.floor(Math.random() * bots.length)];
    state.chat.push({ uid: b.id, name: b.name, text: BOT_CHAT[Math.floor(Math.random() * BOT_CHAT.length)], t: Date.now() });
    if (state.chat.length > 40) state.chat = state.chat.slice(-40);
  }

  // ---------- Ovozli chat (WebRTC mesh, signal polling orqali) ----------
  const voice = { on: false, stream: null, pcs: new Map(), audios: new Map(), talk: false };

  function sendSignal(to, payload) {
    if (!net || !to) return;
    if (isHost) { pushSignal(myId, to, payload); drainSignals(); }
    else sendAction('signal', { to, data: payload });
  }
  function ensureVoicePeer(peerId, initiate = true) {
    if (!voice.on || !voice.stream || !peerId || peerId === myId) return null;
    let pc = voice.pcs.get(peerId);
    if (pc) return pc;
    try { pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }); } catch { return null; }
    pc._pending = [];
    voice.pcs.set(peerId, pc);
    for (const t of voice.stream.getTracks()) { try { pc.addTrack(t, voice.stream); } catch { /* ignore */ } }
    pc.onicecandidate = (e) => {
      if (e.candidate && e.candidate.candidate) sendSignal(peerId, { kind: 'ice', candidate: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate });
    };
    pc.ontrack = (e) => {
      let a = voice.audios.get(peerId);
      if (!a) {
        a = new Audio();
        a.autoplay = true;
        a.style.display = 'none';
        document.body.appendChild(a);
        voice.audios.set(peerId, a);
      }
      a.srcObject = e.streams[0] || new MediaStream([e.track]);
      a.play().catch(() => {});
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { try { pc.close(); } catch { /* ignore */ } voice.pcs.delete(peerId); }
    };
    if (initiate && myId < peerId) {
      pc.createOffer().then((off) => pc.setLocalDescription(off))
        .then(() => sendSignal(peerId, { kind: 'offer', sdp: pc.localDescription.sdp }))
        .catch(() => {});
    }
    return pc;
  }
  function resetPeer(peerId) {
    const old = voice.pcs.get(peerId);
    if (old) { try { old.close(); } catch { /* ignore */ } voice.pcs.delete(peerId); }
    ensureVoicePeer(peerId, true);
  }
  async function handleVoiceSignal(sig) {
    const from = sig.from;
    const d = sig.data || {};
    if (!from || !d || !d.kind || from === myId) return;
    if (d.kind === 'hello') {
      if (voice.on) resetPeer(from);
      return;
    }
    if (!voice.on || !voice.stream) return;
    let pc = voice.pcs.get(from);
    if (!pc) pc = ensureVoicePeer(from, false);
    if (!pc) return;
    try {
      if (d.kind === 'offer') {
        await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
        for (const c of pc._pending.splice(0)) { try { await pc.addIceCandidate(c); } catch { /* ignore */ } }
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        sendSignal(from, { kind: 'answer', sdp: pc.localDescription.sdp });
      } else if (d.kind === 'answer') {
        if (pc.signalingState !== 'stable') {
          await pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
          for (const c of pc._pending.splice(0)) { try { await pc.addIceCandidate(c); } catch { /* ignore */ } }
        }
      } else if (d.kind === 'ice') {
        if (pc.remoteDescription && pc.remoteDescription.type) { try { await pc.addIceCandidate(d.candidate); } catch { /* ignore */ } }
        else pc._pending.push(d.candidate);
      }
    } catch (e) { /* ulanish qayta urinadi */ }
  }
  function drainSignals() {
    const sigs = state.signals || [];
    let maxId = lastSignalSeen;
    for (const s of sigs) {
      if (!s || !s.id) continue;
      if (s.id > maxId) maxId = s.id;
    }
    for (const s of sigs) {
      if (s && s.id > lastSignalSeen) {
        lastSignalSeen = s.id;
        if (s.to === myId) handleVoiceSignal(s);
      }
    }
    lastSignalSeen = maxId;
  }
  function syncVoicePeers() {
    if (!voice.on) return;
    const ids = new Set();
    for (const p of state.players || []) {
      if (!p.bot && p.id !== myId) {
        ids.add(p.id);
        ensureVoicePeer(p.id, true);
      }
    }
    for (const [id, pc] of voice.pcs) {
      if (!ids.has(id)) { try { pc.close(); } catch { /* ignore */ } voice.pcs.delete(id); }
    }
    for (const [id, a] of voice.audios) {
      if (!ids.has(id)) { try { a.srcObject = null; a.remove(); } catch { /* ignore */ } voice.audios.delete(id); }
    }
  }
  function setTalk(on) {
    voice.talk = !!on && voice.on;
    if (voice.stream) for (const t of voice.stream.getAudioTracks()) t.enabled = voice.talk;
    talkEl.classList.toggle('on', voice.talk);
  }
  function stopVoice() {
    setTalk(false);
    for (const pc of voice.pcs.values()) { try { pc.close(); } catch { /* ignore */ } }
    voice.pcs.clear();
    for (const a of voice.audios.values()) { try { a.srcObject = null; a.remove(); } catch { /* ignore */ } }
    voice.audios.clear();
    if (voice.stream) for (const t of voice.stream.getTracks()) { try { t.stop(); } catch { /* ignore */ } }
    voice.stream = null;
    voice.on = false;
    talkEl.classList.add('hidden');
    voiceBtn.classList.remove('on');
    voiceBtn.textContent = '🎤 Ovoz';
  }
  async function toggleVoice() {
    if (!net) { ctx.toast('Ovozli chat onlayn xonada ishlaydi. Botlar bilan matnli chat bor.'); return; }
    if (voice.on) { stopVoice(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { ctx.toast('Brauzer mikrofonga ruxsat bermayapti.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      voice.stream = stream;
      voice.on = true;
      for (const t of stream.getAudioTracks()) t.enabled = false;
      talkEl.classList.remove('hidden');
      voiceBtn.classList.add('on');
      voiceBtn.textContent = '🎙️ Ovoz yoniq';
      syncVoicePeers();
      const peers = (state.players || []).filter((p) => !p.bot && p.id !== myId);
      for (const p of peers) sendSignal(p.id, { kind: 'hello' });
      // hello dan keyin kichik ID initiator bo‘lib offer yuboradi
      for (const p of peers) if (myId < p.id) resetPeer(p.id);
      ctx.toast('Ovoz yoqildi. Gapirish uchun V ni yoki tugmani ushlab turing.');
    } catch (e) {
      ctx.toast('Mikrofon ruxsati berilmadi.');
    }
  }

  // ---------- Tarmoq: xabar yuborish ----------
  let actionChain = Promise.resolve();
  function callRpc(fn, args) {
    if (!rpc) return Promise.reject(new Error('Server bilan aloqa yo‘q.'));
    return rpc(fn, args);
  }
  function sendAction(kind, data = {}) {
    if (!net || isHost || closed) return;
    actionChain = actionChain.then(async () => {
      if (disposed || closed || !net || isHost) return;
      try {
        await callRpc('mafia_action', { p_code: roomCode, p_kind: kind, p_data: data });
      } catch (e) {
        if (e && e.status && /topilmadi|yopilgan|a’zosi|tugagan/.test(e.message || '')) onRoomClosed();
      }
    }).catch(() => undefined);
  }
  function schedulePush() {
    dirty = true;
    if (!net || !isHost || closed) return;
    if (pushTimer) return;
    pushTimer = setTimeout(() => { pushTimer = null; flushPush(); }, 110);
  }
  async function flushPush() {
    if (!net || !isHost || pushing || closed || disposed) return;
    if (!dirty) return;
    dirty = false;
    pushing = true;
    try {
      const r = await callRpc('mafia_set', {
        p_code: roomCode, p_state: state, p_seen: lastSeq,
        p_status: state.status === 'waiting' ? 'waiting' : state.status === 'over' ? 'done' : 'playing',
      });
      if (r && Array.isArray(r.actions) && r.actions.length) {
        let any = false;
        for (const a of r.actions) {
          if (Number(a.seq) <= lastSeq) continue;
          lastSeq = Number(a.seq);
          handleAction(a.uid, a.kind, a.data || {});
          any = true;
        }
        if (any) afterChange();
      }
    } catch (e) {
      if (e && e.status && /topilmadi|yopilgan/.test(e.message || '')) onRoomClosed();
    }
    pushing = false;
    if (dirty && !disposed && !closed) schedulePush();
  }

  function onRoomClosed() {
    if (closed || disposed || !net) return;
    closed = true;
    stopVoice();
    ctx.toast('Xona egasi chiqib ketdi yoki xona yopildi.', 3200);
    if (!ended) { ended = true; setTimeout(() => { if (!disposed) ctx.finish('lose'); }, 900); }
  }

  // ---------- O‘yin dvigateli (faqat host / bot rejimi) ----------
  const alivePlayers = () => (state.players || []).filter((p) => p.alive !== false && !p.spectator);

  function addBot(silent = false) {
    if (state.status !== 'waiting' || (state.players || []).length >= 10) return null;
    const used = new Set((state.players || []).map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || `Bot ${state.players.length + 1}`;
    const id = 'bot_' + Math.random().toString(36).slice(2, 8);
    const n = state.players.length;
    const ang = (n / 10) * Math.PI * 2 + 0.5;
    const p = {
      id, name, bot: true, host: false, alive: true, look: randomLook(),
      x: Math.round(Math.cos(ang) * 3.5 * 100) / 100, z: Math.round(Math.sin(ang) * 3.5 * 100) / 100, ry: Math.atan2(-Math.cos(ang), -Math.sin(ang)),
    };
    state.players.push(p);
    if (!silent) { pushLog(`${name} (bot) xonaga qo‘shildi.`); afterChange(); }
    return p;
  }

  function startGame() {
    const players = state.players || [];
    if (state.status !== 'waiting') return;
    while (players.length < 6) { if (!addBot(true)) break; }
    const active = players.filter((p) => !p.spectator);
    if (active.length < 6) { ctx.toast('Kamida 6 o‘yinchi kerak.'); return; }
    const n = active.length;
    const mafiaN = n >= 9 ? 2 : 1;
    const ids = shuffle(active.map((p) => p.id));
    const roles = {};
    ids.forEach((id, i) => {
      roles[id] = i < mafiaN ? 'mafia' : i === mafiaN ? 'doctor' : i === mafiaN + 1 ? 'commish' : 'civil';
    });
    state.roles = roles;
    state.reveal = null;
    state.winner = null;
    state.lastNight = null;
    state.votes = {};
    state.night = { mafia: null, doctor: null, commish: null, acted: { mafia: false, doctor: false, commish: false } };
    state.day = 1;
    state.status = 'day';
    state.phaseEnds = Date.now() + DAY_MS;
    state.chat = [];
    state.log = [];
    for (const p of active) p.alive = true;
    botVotes = {};
    pushLog(`O‘yin boshlandi! ${n} o‘yinchi: ${mafiaN} Mafia, 1 Doktor, 1 Komissar, ${n - mafiaN - 2} tinch aholi.`, 'sys');
    pushLog('1-kun. Muhokama qiling — kim mafia?', 'sys');
    showRoleToast();
    afterChange();
  }

  function showRoleToast() {
    const r = myRole();
    const meta = ROLE_META[r];
    if (!meta) return;
    if (net && !isHost) return; // guest keyingi pollingda ko‘radi
    ctx.toast(`Sizning rolingiz: ${meta.icon} ${meta.name}`, 3600);
  }

  function applyVote(uid, target) {
    if (state.status !== 'vote') return;
    const voter = playerById(uid); const tgt = playerById(target);
    if (!voter || voter.alive === false || voter.spectator) return;
    if (!tgt || tgt.alive === false || tgt.spectator || target === uid) return;
    state.votes[uid] = target;
    dirty = true;
  }

  function applyNight(uid, target) {
    if (state.status !== 'night') return;
    const role = state.roles ? state.roles[uid] : '';
    const tgt = playerById(target);
    if (!role || !tgt || tgt.alive === false) return;
    if (!state.night) state.night = { mafia: null, doctor: null, commish: null, acted: { mafia: false, doctor: false, commish: false } };
    const n = state.night;
    if (!n.acted) n.acted = { mafia: false, doctor: false, commish: false };
    if (role === 'mafia') { n.mafia = target; n.acted.mafia = true; }
    else if (role === 'doctor') { n.doctor = target; n.acted.doctor = true; }
    else if (role === 'commish') {
      n.commish = target; n.acted.commish = true;
      if (!state.reports) state.reports = {};
      if (!state.reports[uid]) state.reports[uid] = [];
      state.reports[uid].push({ day: state.day, targetId: target, name: tgt.name, isMafia: state.roles[target] === 'mafia' });
      if (state.reports[uid].length > 12) state.reports[uid] = state.reports[uid].slice(-12);
    }
    dirty = true;
  }

  function planBotNight() {
    const n = state.night;
    const acted = n.acted || (n.acted = { mafia: false, doctor: false, commish: false });
    const alive = alivePlayers();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    for (const b of state.players) {
      if (!b.bot || b.alive === false) continue;
      const role = state.roles[b.id];
      if (role === 'mafia' && !acted.mafia) {
        const targets = alive.filter((p) => state.roles[p.id] !== 'mafia');
        if (targets.length) { n.mafia = pick(targets).id; acted.mafia = true; }
      } else if (role === 'doctor' && !acted.doctor) {
        if (alive.length) { n.doctor = pick(alive).id; acted.doctor = true; }
      } else if (role === 'commish' && !acted.commish) {
        const targets = alive.filter((p) => p.id !== b.id);
        if (targets.length) {
          const t = pick(targets);
          n.commish = t.id; acted.commish = true;
          if (!state.reports) state.reports = {};
          if (!state.reports[b.id]) state.reports[b.id] = [];
          state.reports[b.id].push({ day: state.day, targetId: t.id, name: t.name, isMafia: state.roles[t.id] === 'mafia' });
        }
      }
    }
  }

  function nightComplete() {
    const n = state.night || {};
    const acted = n.acted || {};
    for (const role of ['mafia', 'doctor', 'commish']) {
      const actors = state.players.filter((p) => p.alive !== false && !p.bot && state.roles && state.roles[p.id] === role);
      if (!actors.length) continue;
      if (!acted[role]) return false;
    }
    return true;
  }

  function planBotVotes() {
    botVotes = {};
    const now = Date.now();
    const alive = alivePlayers();
    for (const b of state.players) {
      if (!b.bot || b.alive === false) continue;
      const targets = alive.filter((p) => p.id !== b.id && !(state.roles[b.id] === 'mafia' && state.roles[p.id] === 'mafia' && !easy));
      if (!targets.length) continue;
      const target = targets[Math.floor(Math.random() * targets.length)];
      botVotes[b.id] = { at: now + 2500 + Math.random() * Math.min(16000, VOTE_MS - 4000), target: target.id };
    }
  }

  function allVoted() {
    return alivePlayers().every((p) => state.votes && state.votes[p.id]);
  }

  function checkWin() {
    const alive = alivePlayers();
    const m = alive.filter((p) => state.roles[p.id] === 'mafia').length;
    const t = alive.length - m;
    let winner = null;
    if (m === 0) winner = 'town';
    else if (m >= t) winner = 'mafia';
    if (!winner) return false;
    state.status = 'over';
    state.winner = winner;
    state.phaseEnds = 0;
    state.reveal = { ...state.roles };
    state.night = {};
    pushLog(winner === 'mafia' ? '🕶️ Mafia g‘alaba qozondi! Shahar qo‘lga olindi.' : '🏆 Tinch aholi g‘alaba qozondi! Mafia topildi.', 'win');
    dirty = true;
    return true;
  }

  function resolveVote() {
    if (state.status !== 'vote') return;
    const alive = alivePlayers();
    const aliveIds = new Set(alive.map((p) => p.id));
    const tally = {};
    for (const [voter, t] of Object.entries(state.votes || {})) {
      if (aliveIds.has(voter) && aliveIds.has(t)) tally[t] = (tally[t] || 0) + 1;
    }
    const entries = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    let outId = null;
    if (entries.length && (entries.length === 1 || entries[0][1] > entries[1][1])) outId = entries[0][0];
    if (entries.length) {
      pushLog('Ovozlar: ' + entries.map(([id, c]) => `${(playerById(id) || {}).name || '?'} — ${c}`).join(', '), 'vote');
    }
    state.votes = {};
    if (outId) {
      const p = playerById(outId);
      if (p) {
        p.alive = false;
        const r = state.roles[outId];
        pushLog(`${p.name} ovoz berish orqali shahardan chiqarildi. Uning roli: ${ROLE_META[r] ? ROLE_META[r].name : r}.`, 'vote');
      }
    } else {
      pushLog('Ovozlar teng bo‘ldi yoki hech kim ovoz bermadi — bugun hech kim chiqarilmadi.', 'sys');
    }
    if (checkWin()) return;
    state.status = 'night';
    state.night = { mafia: null, doctor: null, commish: null, acted: { mafia: false, doctor: false, commish: false } };
    state.phaseEnds = Date.now() + NIGHT_MS;
    botVotes = {};
    planBotNight();
    pushLog(`${state.day}-tun boshlandi. Shahar uyquga ketdi...`, 'sys');
    dirty = true;
  }

  function resolveNight() {
    if (state.status !== 'night') return;
    const n = state.night || {};
    const victimId = n.mafia || null;
    const saved = !!victimId && n.doctor === victimId;
    let killed = null;
    if (victimId && !saved) {
      const p = playerById(victimId);
      if (p && p.alive !== false) {
        p.alive = false;
        killed = p;
        const r = state.roles[victimId];
        pushLog(`Tun o‘tdi. Ertalab ${p.name} o‘lik holda topildi. Uning roli: ${ROLE_META[r] ? ROLE_META[r].name : r}.`, 'death');
      }
    }
    if (!killed) {
      if (victimId && saved) pushLog('Tun o‘tdi. Hech kim o‘lmadi — Doktor kimnidir qutqarib qoldi!', 'sys');
      else pushLog('Tun o‘tdi. Hech kim o‘lmadi.', 'sys');
    }
    state.lastNight = { day: state.day, killed: killed ? killed.name : '', saved: !!victimId && saved };
    state.night = {};
    if (checkWin()) return;
    state.day += 1;
    state.status = 'day';
    state.phaseEnds = Date.now() + DAY_MS;
    state.votes = {};
    botVotes = {};
    pushLog(`${state.day}-kun boshlandi. Muhokama qiling!`, 'sys');
    dirty = true;
  }

  function hostTick() {
    if (!isHost || disposed || closed) return;
    const now = Date.now();
    const st = state.status;
    if (st === 'waiting') {
      if (roomMode === 'random' && net && state.players.length >= 6) { startGame(); return; }
      if (state.players.length < 2 && !net) return;
    } else if (st === 'day') {
      if (now >= state.phaseEnds) {
        state.status = 'vote';
        state.phaseEnds = now + VOTE_MS;
        state.votes = {};
        planBotVotes();
        pushLog('☀️ Kun tugadi. Ovoz berish boshlandi — kim mafia deb o‘ylaysiz?', 'sys');
        afterChange();
      }
    } else if (st === 'vote') {
      let added = false;
      for (const [bid, plan] of Object.entries(botVotes)) {
        if (now >= plan.at && !(state.votes && state.votes[bid])) {
          const b = playerById(bid); const t = playerById(plan.target);
          if (b && b.alive !== false && t && t.alive !== false) { state.votes[bid] = plan.target; added = true; }
        }
      }
      if (added) { dirty = true; schedulePush(); }
      if (allVoted() || now >= state.phaseEnds) resolveVote();
    } else if (st === 'night') {
      if (nightComplete() || now >= state.phaseEnds) resolveNight();
    }
    if (dirty) schedulePush();
  }

  // ---------- Host: kelgan amallarni qo‘llash ----------
  function handleAction(uid, kind, data) {
    const p = playerById(uid);
    if (kind === 'join') {
      if (!p) {
        const name = String(data.name || 'O‘yinchi').slice(0, 24);
        const n = state.players.length;
        const ang = (n / 10) * Math.PI * 2 + 0.5;
        const spectator = state.status !== 'waiting';
        const np = {
          id: uid, name, bot: false, host: uid === state.hostId, alive: !spectator, spectator,
          look: randomLook(),
          x: Math.round(Math.cos(ang) * 3.5 * 100) / 100, z: Math.round(Math.sin(ang) * 3.5 * 100) / 100,
          ry: Math.atan2(-Math.cos(ang), -Math.sin(ang)),
        };
        state.players.push(np);
        pushLog(spectator ? `${name} tomoshabin sifatida kuzatmoqda.` : `${name} xonaga qo‘shildi.`);
      } else if (state.status === 'waiting' && data.name) {
        p.name = String(data.name).slice(0, 24);
      }
    } else if (kind === 'leave') {
      if (p) {
        if (state.status === 'waiting') {
          state.players = state.players.filter((x) => x.id !== uid);
          pushLog(`${p.name} xonadan chiqdi.`);
        } else {
          if (p.alive !== false) { p.alive = false; pushLog(`${p.name} o‘yindan chiqdi.`); }
        }
      }
    } else if (kind === 'move') {
      if (p && p.alive !== false && p.id !== state.hostId) {
        const c = clampPos(data.x, data.z);
        p.x = c.x; p.z = c.z; p.ry = Number(data.ry) || 0;
        dirty = true;
      }
    } else if (kind === 'look') {
      if (p) { p.look = normalizeLook(data.look || data); dirty = true; }
    } else if (kind === 'vote') {
      if (uid !== state.hostId) applyVote(uid, String(data.target || ''));
      else applyVote(uid, String(data.target || ''));
    } else if (kind === 'night') {
      applyNight(uid, String(data.target || ''));
    } else if (kind === 'chat') {
      pushChat(uid, data.text);
    } else if (kind === 'signal') {
      if (data.to) pushSignal(uid, String(data.to), data.data || {});
    } else if (kind === 'start') {
      if (uid === state.hostId && state.status === 'waiting') startGame();
    } else if (kind === 'addbot') {
      if (uid === state.hostId && state.status === 'waiting') addBot();
    }
  }

  function pushSignal(from, to, data) {
    if (!state.signals) state.signals = [];
    state.sigSeq = (Number(state.sigSeq) || 0) + 1;
    state.signals.push({ id: state.sigSeq, from, to, data });
    if (state.signals.length > 26) state.signals = state.signals.slice(-26);
    dirty = true;
    if (isHost) schedulePush();
  }

  function processActions(actions) {
    if (!Array.isArray(actions) || !actions.length) return false;
    let any = false;
    for (const a of actions) {
      if (Number(a.seq) > lastSeq) lastSeq = Number(a.seq);
      handleAction(a.uid, a.kind, a.data || {});
      any = true;
    }
    return any;
  }

  function afterChange() {
    if (disposed) return;
    syncVoicePeers();
    renderAll();
    checkFinish();
    if (isHost) schedulePush();
  }

  // ---------- Tarmoqdan holat olish ----------
  function applyRemoteState(r) {
    const incoming = r.state && typeof r.state === 'object' ? r.state : {};
    state = { ...blankState(), ...incoming };
    state.players = incoming.players || [];
    state.votes = incoming.votes || {};
    state.chat = incoming.chat || [];
    state.log = incoming.log || [];
    state.signals = incoming.signals || [];
    state.reports = incoming.reports || {};
    you = r.you || you;
    if (r.status === 'done' && state.status !== 'over' && state.status !== 'waiting') { onRoomClosed(); return; }
    if (!playersInit && state.players.length) initLocalPos();
    sc.setPlayers(state.players, myId);
    syncVoicePeers();
    renderAll();
    checkFinish();
  }

  async function pollOnce() {
    if (disposed || closed || !net) return;
    try {
      if (isHost) {
        const r = await callRpc('mafia_poll', { p_code: roomCode, p_after: lastSeq });
        let any = processActions(r.actions);
        if (any) afterChange();
        if (r.you) { you = r.you; }
        drainSignals();
      } else {
        const r = await callRpc('mafia_poll', { p_code: roomCode });
        applyRemoteState(r);
        drainSignals();
      }
    } catch (e) {
      if (e && e.status && /topilmadi|yopilgan|a’zosi/.test(e.message || '')) onRoomClosed();
    }
  }

  // ---------- Lokal harakat (o‘yinchi o‘zi) ----------
  function initLocalPos() {
    if (local || playersInit) return;
    playersInit = true;
    const players = state.players || [];
    const idx = players.findIndex((p) => p.id === myId);
    const ang = (Math.max(0, idx) / Math.max(1, players.length)) * Math.PI * 2;
    local = { x: Math.cos(ang) * 3.6, z: Math.sin(ang) * 3.6, ry: Math.atan2(-Math.cos(ang), -Math.sin(ang)) };
    sc.setLocal(local.x, local.z, local.ry);
  }

  const keys = new Set();
  const touchDir = { up: false, down: false, left: false, right: false };
  let lastMoveSent = 0;

  function onKeyDown(e) {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName || '')) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); if (k.startsWith('arrow')) e.preventDefault(); }
    if (k === 'v' && !e.repeat) { if (voice.on) setTalk(true); }
  }
  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    keys.delete(k);
    if (k === 'v') setTalk(false);
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function canMove() {
    const p = mePlayer();
    if (!p) return false;
    if (state.status === 'waiting') return !p.spectator;
    if (state.status === 'day' || state.status === 'vote') return p.alive !== false;
    return false;
  }

  function updateLocal(dt) {
    if (!local) return;
    let vx = 0; let vz = 0;
    if (keys.has('a') || keys.has('arrowleft') || touchDir.left) vx -= 1;
    if (keys.has('d') || keys.has('arrowright') || touchDir.right) vx += 1;
    if (keys.has('w') || keys.has('arrowup') || touchDir.up) vz -= 1;
    if (keys.has('s') || keys.has('arrowdown') || touchDir.down) vz += 1;
    let moved = false;
    if ((vx || vz) && canMove()) {
      const len = Math.hypot(vx, vz);
      vx /= len; vz /= len;
      const speed = 3.5;
      let nx = local.x + vx * speed * dt;
      let nz = local.z + vz * speed * dt;
      const r = Math.hypot(nx, nz);
      if (r > 11.8) { nx *= 11.8 / r; nz *= 11.8 / r; }
      const rc = Math.hypot(nx, nz);
      if (rc < 2.6) {
        if (rc < 0.001) { nx = 2.6; nz = 0; } else { nx *= 2.6 / rc; nz *= 2.6 / rc; }
      }
      local.x = nx; local.z = nz;
      local.ry = Math.atan2(vx, vz);
      moved = true;
    }
    sc.setLocal(local.x, local.z, local.ry);
    if (moved && !net) {
      const p = mePlayer();
      if (p) { p.x = Math.round(local.x * 100) / 100; p.z = Math.round(local.z * 100) / 100; p.ry = Math.round(local.ry * 100) / 100; }
    }
    if (moved && net) {
      const now = performance.now();
      if (now - lastMoveSent > 120) {
        lastMoveSent = now;
        const payload = { x: Math.round(local.x * 100) / 100, z: Math.round(local.z * 100) / 100, ry: Math.round(local.ry * 100) / 100 };
        if (isHost) {
          const p = mePlayer();
          if (p) { p.x = payload.x; p.z = payload.z; p.ry = payload.ry; dirty = true; schedulePush(); }
        } else {
          sendAction('move', payload);
        }
      }
    }
  }

  // ---------- UI: role, log, chat, panel ----------
  const labelEls = new Map();

  function syncLabels() {
    const players = state.players || [];
    const ids = new Set(players.map((p) => p.id));
    for (const [id, el] of labelEls) {
      if (!ids.has(id)) { el.remove(); labelEls.delete(id); }
    }
    const mates = new Set(mafiaMateIds());
    for (const p of players) {
      let el = labelEls.get(p.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'mf-label';
        labelsEl.appendChild(el);
        labelEls.set(p.id, el);
      }
      el.classList.toggle('me', p.id === myId);
      el.classList.toggle('dead', p.alive === false);
      el.classList.toggle('mate', mates.has(p.id) && p.id !== myId && p.alive !== false);
      el.innerHTML = `${p.id === myId ? '⭐ ' : ''}${esc(p.name)}${p.alive === false && !p.spectator ? ' ☠️' : ''}${p.id === state.hostId ? ' 👑' : ''}`;
    }
  }
  function updateLabelPositions() {
    for (const [id, el] of labelEls) {
      const pr = sc.projectPlayer(id);
      if (!pr) { el.style.display = 'none'; continue; }
      el.style.display = '';
      el.style.left = (pr.x * 100).toFixed(2) + '%';
      el.style.top = (pr.y * 100).toFixed(2) + '%';
    }
  }

  function roleCardHtml() {
    const r = myRole();
    const meta = ROLE_META[r];
    const me = mePlayer();
    if (!meta) {
      return `<div class="mf-rolecard" style="--rc:#b08a4a"><div class="mf-role-ico">🎭</div><div><div class="mf-role-name">Rol yashirin</div><div class="mf-role-desc">O‘yin boshlanganda tizim sizga yashirin rol beradi.</div></div></div>`;
    }
    let extra = '';
    if (r === 'mafia') {
      const mates = mafiaMateIds().filter((id) => id !== myId).map((id) => (playerById(id) || {}).name).filter(Boolean);
      if (mates.length) extra += `<div class="mf-team">Jamoangiz: <b>${mates.map(esc).join(', ')}</b></div>`;
    }
    if (r === 'commish') {
      const reps = (state.reports && state.reports[myId]) || [];
      if (reps.length) {
        extra += `<div class="mf-reports">${reps.slice(-4).map((x) => `<div>${Number(x.day) || '?'}-tun: <b>${esc(x.name || (playerById(x.targetId) || {}).name || '?')}</b> — ${x.isMafia ? '<span style="color:#ff6b6b">MAFIA!</span>' : '<span style="color:#7be08a">tinch aholi</span>'}</div>`).join('')}</div>`;
      }
    }
    const deadTag = me && me.alive === false && state.status !== 'waiting' ? '<div class="mf-dead">Siz o‘ldingiz — kuzatasiz</div>' : '';
    return `<div class="mf-rolecard" style="--rc:${meta.color}"><div class="mf-role-ico">${meta.icon}</div><div><div class="mf-role-name">${esc(meta.name)}${state.day ? ` · ${state.day}-${state.status === 'night' ? 'tun' : 'kun'}` : ''}</div><div class="mf-role-desc">${esc(meta.desc)}</div>${extra}${deadTag}</div></div>`;
  }

  function lobbyHtml() {
    const players = state.players || [];
    const host = state.hostId === myId || !net;
    const chips = players.map((p) => `<span class="mf-pchip ${p.host ? 'host' : ''} ${p.id === myId ? 'me' : ''}">${p.host ? '👑 ' : ''}${esc(p.name)}${p.bot ? ' 🤖' : ''}${p.id === myId ? ' (siz)' : ''}</span>`).join('');
    let html = `<div class="mf-pcard"><div class="mf-ptitle"><span>🎭 Kutish xonasi</span><span style="font-size:11px;color:#c5cedd;font-weight:700;">${players.length} / 6+ o‘yinchi</span></div>`;
    html += `<div class="mf-plist">${chips || '<span class="mf-phint">Hech kim yo‘q...</span>'}</div>`;
    html += `<div class="mf-phint" style="margin-top:7px;">Rollar: <b>1 Mafia</b>, <b>1 Doktor</b>, <b>1 Komissar</b>, qolganlari tinch aholi. 9+ o‘yinchida 2 Mafia. Kamida 6 kishi kerak.</div>`;
    if (net && roomMode === 'random' && players.length < 6) html += `<div class="mf-phint" style="margin-top:5px;"><span class="pulse-dot"></span> Tasodifiy o‘yinchilar qo‘shilmoqda... 6 kishi to‘lganda o‘yin avtomatik boshlanadi.</div>`;
    if (net && roomMode !== 'random' && !host) html += `<div class="mf-phint" style="margin-top:5px;">Xona egasi o‘yinni boshlashini kuting. Kalitni do‘stlaringizga yuboring.</div>`;
    if (host && !(net && roomMode === 'random')) {
      html += `<div class="mf-btns"><button class="mf-pbtn primary" data-act="start" ${players.length >= 6 ? '' : ''}>▶ O‘yinni boshlash${players.length < 6 ? ' (botlar bilan to‘ldiriladi)' : ''}</button><button class="mf-pbtn" data-act="addbot" ${players.length >= 10 ? 'disabled' : ''}>🤖 Bot qo‘shish</button></div>`;
    }
    html += `</div>`;
    return html;
  }

  function playersGrid(attr, filterFn, selectedId, disabled = false) {
    const me = mePlayer();
    const items = (state.players || []).filter((p) => p.alive !== false && !p.spectator && filterFn(p));
    if (!items.length) return '<div class="mf-phint">Hozircha mos o‘yinchi yo‘q.</div>';
    return `<div class="mf-btns">${items.map((p) => {
      const sel = selectedId === p.id;
      const mates = new Set(mafiaMateIds());
      const cls = `mf-pbtn ${sel ? 'sel' : ''} ${attr === 'night' && myRole() === 'mafia' ? 'danger' : ''}`;
      return `<button class="${cls}" data-${attr}="${esc(p.id)}" ${disabled ? 'disabled' : ''}>${sel ? '✓ ' : ''}${esc(p.name)}${p.id === myId ? ' ⭐' : ''}${p.bot ? ' 🤖' : ''}${p.id === state.hostId ? ' 👑' : ''}${mates.has(p.id) && p.id !== myId ? ' 🕶️' : ''}</button>`;
    }).join('')}</div>`;
  }

  function dayHtml() {
    const me = mePlayer();
    return `<div class="mf-pcard"><div class="mf-ptitle"><span>☀️ ${state.day}-kun — muhokama</span></div>
      <div class="mf-phint">Hamma gaplashadi: mikrofon (🎤) yoki chat orqali. Kimning gapi shubhali? Kun tugagach ovoz berish boshlanadi.</div>
      ${me && me.alive === false ? '<div class="mf-phint" style="margin-top:5px;color:#ff9a9a;">Siz o‘lgansiz. Ovoz bering yoki tomosha qiling — g‘alaba jamoangizga bog‘liq.</div>' : ''}
      ${net ? '' : '<div class="mf-phint" style="margin-top:5px;">🤖 Botlar bilan mashq rejimi. Ovoz berishda botlar ham ovoz beradi.</div>'}
    </div>`;
  }

  function voteHtml() {
    const me = mePlayer();
    const alive = me && me.alive !== false && !me.spectator;
    const voted = myVote || (state.votes && state.votes[myId]);
    const votedName = voted ? (playerById(voted) || {}).name || '' : '';
    let html = `<div class="mf-pcard"><div class="mf-ptitle"><span>🗳️ Ovoz berish — ${state.day}-kun</span></div>`;
    if (!alive) {
      html += `<div class="mf-phint">Siz ovoz bera olmaysiz (o‘lgansiz yoki tomoshabinsiz). Qolganlar ovoz bermoqda...</div>`;
    } else if (voted) {
      html += `<div class="mf-phint">Siz <b>${esc(votedName)}</b> uchun ovoz berdingiz. Boshqa o‘yinchilar ovozini kuting...</div>`;
    } else {
      html += `<div class="mf-phint">Kim mafia deb o‘ylaysiz? Bir o‘yinchini tanlang. Ko‘p ovoz olgan chiqariladi.</div>`;
      html += playersGrid('vote', (p) => p.id !== myId, null, false);
    }
    const total = Object.keys(state.votes || {}).length;
    const aliveN = alivePlayers().length;
    html += `<div class="mf-phint" style="margin-top:6px;">Ovoz berdi: <b>${total}</b> / ${aliveN}</div></div>`;
    return html;
  }

  function nightHtml() {
    const r = myRole();
    const meta = ROLE_META[r];
    const me = mePlayer();
    const alive = me && me.alive !== false && !me.spectator;
    const night = state.night || {};
    const acted = (night.acted || {})[r] || !!myNight;
    let html = `<div class="mf-pcard"><div class="mf-ptitle"><span>🌙 ${state.day}-tun${meta ? ` — ${meta.icon} ${esc(meta.name)}` : ''}</span></div>`;
    if (!alive) {
      html += `<div class="mf-phint">Tun. Siz kuzatuvchisiz — shahar uyquda.</div>`;
    } else if (r === 'mafia') {
      if (acted) html += `<div class="mf-phint">Qurbon tanlandi: <b>${esc((playerById(night.mafia) || playerById(myNight) || {}).name || '...')}</b>. Tongni kuting.</div>`;
      else {
        html += `<div class="mf-phint">Kimni o‘ldirasiz? Tinch aholi yoki Komissar bo‘lishi mumkin.</div>`;
        html += playersGrid('night', (p) => !mafiaMateIds().includes(p.id), null, false);
      }
    } else if (r === 'doctor') {
      if (acted) html += `<div class="mf-phint">Davolash tanlandi. Tongni kuting.</div>`;
      else {
        html += `<div class="mf-phint">Kimni davolaysiz? Mafia tanlagan odamni qutqarsangiz, u tirik qoladi.</div>`;
        html += playersGrid('night', () => true, null, false);
      }
    } else if (r === 'commish') {
      if (acted) html += `<div class="mf-phint">Tekshiruv yakunlandi. Natijani chapdagi rolingiz kartasida ko‘rasiz.</div>`;
      else {
        html += `<div class="mf-phint">Kimni tekshirasiz? Mafia yoki tinch aholi ekanini bilib olasiz.</div>`;
        html += playersGrid('night', (p) => p.id !== myId, null, false);
      }
    } else {
      html += `<div class="mf-phint">Siz oddiy aholisiz. Tun — kuting. Ertalab kim o‘lganini bilib olasiz.</div>`;
    }
    html += `</div>`;
    return html;
  }

  function overHtml() {
    const reveal = state.reveal || {};
    const win = state.winner;
    const myR = myRole();
    const won = (win === 'mafia') === (myR === 'mafia');
    const title = win === 'mafia' ? '🕶️ Mafia g‘alaba qozondi!' : '🏆 Tinch aholi g‘alaba qozondi!';
    const rows = (state.players || []).map((p) => {
      const r = reveal[p.id] || (p.id === myId ? myR : '');
      const m = ROLE_META[r] || { icon: '❔', name: 'Noma’lum' };
      return `<span class="mf-pchip ${p.alive === false ? 'dead' : ''}">${m.icon} ${esc(p.name)} — ${esc(m.name)}</span>`;
    }).join('');
    return `<div class="mf-pcard"><div class="mf-ptitle"><span>${title}</span></div>
      <div class="mf-phint">${won ? 'Jamoangiz yutdi! 🎉' : 'Jamoangiz yutqazdi. Keyingi safar!'}</div>
      <div class="mf-plist" style="margin-top:7px;">${rows}</div></div>`;
  }

  function panelHtml() {
    switch (state.status) {
      case 'waiting': return lobbyHtml();
      case 'day': return dayHtml();
      case 'vote': return voteHtml();
      case 'night': return nightHtml();
      case 'over': return overHtml();
      default: return '';
    }
  }

  function panelSig() {
    const ps = (state.players || []).map((p) => `${p.id}:${p.name}:${p.alive}:${p.spectator ? 1 : 0}:${p.host ? 1 : 0}`).join('|');
    const votes = Object.entries(state.votes || {}).map(([a, b]) => `${a}>${b}`).join(',');
    const reps = (((state.reports || {})[myId] || []).length);
    return [state.status, state.day, ps, votes, myVote || '', myNight || '', reps, state.winner || '', state.hostId, isHost, JSON.stringify(state.night?.acted || {}), state.night?.mafia || '', state.night?.doctor || '', state.night?.commish || '', myRole()].join('#');
  }

  function renderChat() {
    const chat = state.chat || [];
    const sig = chat.length ? `${chat.length}:${chat[chat.length - 1].t}:${chat[chat.length - 1].text}` : '0';
    if (sig === lastChatSig) return;
    lastChatSig = sig;
    chatListEl.innerHTML = chat.slice(-7).map((c) => `<div class="mf-chatmsg"><b>${esc(c.name)}:</b> ${esc(c.text)}</div>`).join('');
  }

  function renderAll() {
    if (disposed) return;
    const pk = `${state.status}:${state.day}`;
    if (pk !== lastPhaseKey) { lastPhaseKey = pk; myVote = null; myNight = null; }
    // rol kartasi
    const rc = roleCardHtml();
    if (roleEl._sig !== rc) { roleEl._sig = rc; roleEl.innerHTML = rc; }

    // log (oxirgi 2 yozuv)
    const logs = (state.log || []).slice(-2);
    const lsig = logs.map((l) => l.t + l.text).join('|');
    if (logEl._sig !== lsig) {
      logEl._sig = lsig;
      logEl.innerHTML = logs.map((l) => `<div class="mf-logline ${esc(l.kind || 'sys')}">${esc(l.text)}</div>`).join('');
      sysEl.textContent = logs.length ? logs[logs.length - 1].text : '';
    }

    // xona kodi
    if (net && roomCode) {
      codeEl.classList.remove('hidden');
      codeValEl.textContent = roomCode;
    } else {
      codeEl.classList.add('hidden');
    }

    // panel
    const sig = panelSig();
    if (sig !== lastSig) {
      lastSig = sig;
      panelEl.innerHTML = panelHtml();
      const pv = (state.votes || {})[myId];
      if (pv) myVote = pv;
    }

    // chat
    renderChat();
    const chatAllowed = state.status === 'waiting' || state.status === 'day' || state.status === 'vote';
    chatRowEl.classList.toggle('hidden', !chatAllowed);
    if (state.status === 'night') chatInEl.placeholder = 'Tun — shahar uyquda...';

    // yoritish rejimi
    sc.setPhase(state.status === 'day' ? 'day' : state.status === 'vote' ? 'vote' : state.status === 'night' ? 'night' : state.status === 'over' ? 'over' : 'waiting');

    syncLabels();
  }

  function updateTimerUI() {
    const st = state.status;
    const icons = { waiting: '🎭', day: '☀️', vote: '🗳️', night: '🌙', over: '🏁' };
    const names = { waiting: 'Kutish xonasi', day: `${state.day}-kun`, vote: 'Ovoz berish', night: `${state.day}-tun`, over: 'O‘yin tugadi' };
    phaseIcoEl.textContent = icons[st] || '🎭';
    phaseEl.textContent = names[st] || 'Kutish';
    if (state.phaseEnds && (st === 'day' || st === 'vote' || st === 'night')) {
      const left = Math.max(0, Math.ceil((state.phaseEnds - Date.now()) / 1000));
      timerEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    } else {
      timerEl.textContent = '';
    }
  }

  function checkFinish() {
    if (ended || disposed) return;
    if (state.status === 'over' && state.winner) {
      ended = true;
      const myR = myRole();
      const won = (state.winner === 'mafia') === (myR === 'mafia');
      renderAll();
      setTimeout(() => {
        if (disposed) return;
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
        ctx.setStatus(won ? 'G‘alaba!' : 'Mag‘lubiyat', null);
        ctx.finish(won ? 'win' : 'lose');
      }, 1400);
    }
  }

  // ---------- Tugmalar ----------
  function submitVote(targetId) {
    if (state.status !== 'vote' || myVote) return;
    myVote = targetId;
    if (isHost) { applyVote(myId, targetId); afterChange(); }
    else { sendAction('vote', { target: targetId }); renderAll(); }
  }
  function submitNight(targetId) {
    if (state.status !== 'night') return;
    if (myNight) return;
    myNight = targetId;
    if (isHost) { applyNight(myId, targetId); afterChange(); }
    else { sendAction('night', { target: targetId }); renderAll(); }
  }

  root.addEventListener('click', (e) => {
    const actEl = e.target.closest('[data-act]');
    if (actEl) {
      const act = actEl.dataset.act;
      if (act === 'copy') {
        const code = roomCode || '';
        if (navigator.clipboard && code) navigator.clipboard.writeText(code).then(() => ctx.toast('Kalit nusxalandi: ' + code)).catch(() => ctx.toast('Kalit: ' + code, 3000));
        else ctx.toast('Kalit: ' + code, 3000);
      } else if (act === 'custom') openCustom();
      else if (act === 'voice') toggleVoice();
      else if (act === 'start') {
        if (isHost) {
          if (net && state.players.length < 6) { for (let i = state.players.length; i < 6; i += 1) addBot(true); }
          handleAction(myId, 'start', {});
          afterChange();
        }
      } else if (act === 'addbot') {
        if (isHost) { if (isHost && !net) addBot(); else addBot(); }
      }
      return;
    }
    const voteEl = e.target.closest('[data-vote]');
    if (voteEl) { submitVote(voteEl.dataset.vote); return; }
    const nightEl = e.target.closest('[data-night]');
    if (nightEl) { submitNight(nightEl.dataset.night); return; }
  });

  // D-pad
  const dpad = $('mf-dpad');
  const setDir = (el, on) => { const d = el && el.dataset.dir; if (d && d in touchDir) touchDir[d] = on; };
  dpad.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-dir]'); if (b) { e.preventDefault(); setDir(b, true); try { b.setPointerCapture(e.pointerId); } catch { /* ignore */ } } });
  const clearDirs = () => { touchDir.up = touchDir.down = touchDir.left = touchDir.right = false; };
  dpad.addEventListener('pointerup', clearDirs);
  dpad.addEventListener('pointercancel', clearDirs);
  dpad.addEventListener('lostpointercapture', clearDirs);

  // Push-to-talk
  talkEl.addEventListener('pointerdown', (e) => { e.preventDefault(); setTalk(true); });
  talkEl.addEventListener('pointerup', () => setTalk(false));
  talkEl.addEventListener('pointercancel', () => setTalk(false));
  talkEl.addEventListener('pointerleave', () => { if (voice.talk) setTalk(false); });

  // Chat
  function sendChat() {
    const text = chatInEl.value.trim();
    if (!text) return;
    chatInEl.value = '';
    try { chatInEl.blur(); } catch { /* ignore */ }
    if (!(state.status === 'waiting' || state.status === 'day' || state.status === 'vote')) return;
    if (!net) { pushChat(myId, text); afterChange(); }
    else if (isHost) { pushChat(myId, text); afterChange(); }
    else { sendAction('chat', { text }); }
  }
  $('mf-chat-send').addEventListener('click', sendChat);
  chatInEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); sendChat(); } });

  // ---------- Personaj sozlash ----------
  let customTemp = null;
  function openCustom() {
    customTemp = { ...normalizeLook(myLook) };
    drawCustom();
    customEl.classList.remove('hidden');
  }
  function drawCustom() {
    const l = customTemp;
    const sw = (key, colors) => colors.map((c) => `<button class="mf-sw ${l[key] === c ? 'on' : ''}" data-look="${key}" data-color="${c}" style="background:${c};"></button>`).join('');
    customEl.innerHTML = `<div class="mf-cmodal">
      <h3>🎨 Personajni yaratish</h3>
      <div class="mf-crow"><div class="lbl">Teri rangi</div><div class="mf-swatches">${sw('skin', LOOK_PALETTE.skin)}</div></div>
      <div class="mf-crow"><div class="lbl">Soch rangi</div><div class="mf-swatches">${sw('hair', LOOK_PALETTE.hair)}</div></div>
      <div class="mf-crow"><div class="lbl">Kiyim (kostyum) rangi</div><div class="mf-swatches">${sw('shirt', LOOK_PALETTE.shirt)}</div></div>
      <div class="mf-crow"><div class="lbl">Shim rangi</div><div class="mf-swatches">${sw('pants', LOOK_PALETTE.pants)}</div></div>
      <div class="mf-crow"><div class="lbl">Shlyapa (fedora)</div><div class="mf-swatches"><button class="mf-pbtn ${l.hat ? 'sel' : ''}" data-look="hat">${l.hat ? '✓ Kiyingan' : 'Yo‘q'}</button></div></div>
      <div class="mf-cbtns"><button class="mf-pbtn" data-look="cancel">Bekor</button><button class="mf-pbtn primary" data-look="save">Saqlash</button></div>
    </div>`;
  }
  customEl.addEventListener('click', (e) => {
    const el = e.target.closest('[data-look]');
    if (!el) { if (e.target === customEl) customEl.classList.add('hidden'); return; }
    const key = el.dataset.look;
    if (key === 'save') {
      myLook = normalizeLook(customTemp);
      saveLook(myLook);
      customEl.classList.add('hidden');
      if (isHost) {
        const p = mePlayer();
        if (p) { p.look = myLook; dirty = true; if (net) afterChange(); else { sc.setPlayers(state.players, myId); renderAll(); } }
      } else {
        sendAction('look', { look: myLook });
        const p = mePlayer();
        if (p) { p.look = myLook; sc.setPlayers(state.players, myId); }
      }
      ctx.toast('Personaj yangilandi.');
    } else if (key === 'cancel') {
      customEl.classList.add('hidden');
    } else if (key === 'hat') {
      customTemp.hat = !customTemp.hat; drawCustom();
    } else if (el.dataset.color) {
      customTemp[key] = el.dataset.color; drawCustom();
    }
  });

  // ---------- Render sikli ----------
  const offFrame = sc.gl.onFrame((dt) => {
    if (disposed) return;
    updateLocal(dt);
    sc.frame(dt);
    updateLabelPositions();
  });

  // ---------- Boshlash ----------
  function bootHost() {
    state = blankState();
    state.hostId = myId;
    const initialActions = initial && Array.isArray(initial.actions) ? initial.actions : [];
    if (initialActions.length) processActions(initialActions);
    if (!net) {
      // Bot rejimi: o‘yinchi + 5 bot
      state.players.push({
        id: myId, name: myName, bot: false, host: true, alive: true,
        look: myLook, x: 0, z: 3.6, ry: Math.PI,
      });
      initLocalPos();
      for (let i = 0; i < 5; i += 1) addBot(true);
      pushLog('Bot rejimi: 5 bot bilan mashq. Boshlash tugmasini bosing.');
    } else if (!state.players.find((p) => p.id === myId)) {
      // mafia_create javobidagi join amali hali kelmagan bo‘lsa
      handleAction(myId, 'join', { name: myName, host: true });
    }
    const hostMe = state.players.find((p) => p.id === myId);
    if (hostMe) hostMe.look = myLook;
    if (!local) initLocalPos();
    sc.setPlayers(state.players, myId);
    renderAll();
    updateTimerUI();
    tickTimer = setInterval(() => { hostTick(); }, 300);
    if (net) { pollTimer = setInterval(() => { pollOnce(); }, 550); schedulePush(); }
  }
  function bootGuest() {
    state = { ...blankState(), ...(initial && initial.state ? initial.state : {}) };
    you = (initial && initial.you) || you;
    sc.setPlayers(state.players, myId);
    renderAll();
    updateTimerUI();
    pollTimer = setInterval(() => { pollOnce(); }, 550);
  }

  let tickTimer = null;
  let pollTimer = null;
  const uiTimer = setInterval(() => { if (!disposed) { updateTimerUI(); renderChat(); } }, 250);

  if (isHost) bootHost(); else bootGuest();
  // Birinchi holat uchun darhol poll
  if (net) { if (isHost) { pollOnce(); hostTick(); } else pollOnce(); }
  try {
    window.__arenaMafia = {
      state: () => state, role: () => myRole(), local: () => local,
      endNow: () => { if (state.status !== 'waiting' && state.phaseEnds) state.phaseEnds = Date.now() - 1; },
    };
  } catch { /* ignore */ }

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      clearInterval(uiTimer);
      if (tickTimer) clearInterval(tickTimer);
      if (pollTimer) clearInterval(pollTimer);
      if (pushTimer) clearTimeout(pushTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      try { offFrame(); } catch { /* ignore */ }
      stopVoice();
      try { sc.dispose(); } catch { /* ignore */ }
      root.remove();
      style.remove();
    },
  };
}
