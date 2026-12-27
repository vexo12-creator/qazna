// Quoridor — 9x9 labirint o‘yini, devorlar; boy 2.5D grafika, bot va onlayn
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

function inBoard(r, c) { return r >= 0 && r < 9 && c >= 0 && c < 9; }

function edgeOpen(r1, c1, r2, c2, walls) {
  if (r1 === r2) {
    const cHi = Math.max(c1, c2);
    return !walls.some((w) => w.o === 'v' && w.x === cHi && (w.y === r1 - 1 || w.y === r1));
  }
  const rHi = Math.max(r1, r2);
  return !walls.some((w) => w.o === 'h' && w.y === rHi && (w.x === c1 - 1 || w.x === c1));
}

function pawnMoves(r, c, walls, opp) {
  const out = [];
  for (const [dr, dc] of DIRS) {
    const nr = r + dr, nc = c + dc;
    if (!inBoard(nr, nc) || !edgeOpen(r, c, nr, nc, walls)) continue;
    if (opp && opp[0] === nr && opp[1] === nc) {
      const jr = nr + dr, jc = nc + dc;
      if (inBoard(jr, jc) && edgeOpen(nr, nc, jr, jc)) out.push([jr, jc]);
    } else if (!opp || opp[0] !== nr || opp[1] !== nc) {
      out.push([nr, nc]);
    }
  }
  return out;
}

function wallsConflict(a, b) {
  if (a.o === b.o) {
    if (a.o === 'h') return a.y === b.y && Math.abs(a.x - b.x) <= 1;
    return a.x === b.x && Math.abs(a.y - b.y) <= 1;
  }
  const h = a.o === 'h' ? a : b;
  const v = a.o === 'h' ? b : a;
  return v.x > h.x && v.x < h.x + 2 && h.y > v.y && h.y < v.y + 2;
}

function wallInBounds(w) {
  if (w.o === 'h') return w.x >= 0 && w.x <= 7 && w.y >= 1 && w.y <= 8;
  return w.x >= 1 && w.x <= 8 && w.y >= 0 && w.y <= 7;
}

function canPlaceWall(walls, w) {
  if (!wallInBounds(w)) return false;
  for (const old of walls) if (wallsConflict(old, w)) return false;
  return true;
}

function distToGoal(r, c, goalRow, walls) {
  const seen = new Set([r + ',' + c]);
  let frontier = [[r, c, 0]];
  while (frontier.length) {
    const next = [];
    for (const [cr, cc, d] of frontier) {
      if (cr === goalRow) return d;
      for (const [dr, dc] of DIRS) {
        const nr = cr + dr, nc = cc + dc;
        if (!inBoard(nr, nc)) continue;
        const k = nr + ',' + nc;
        if (seen.has(k) || !edgeOpen(cr, cc, nr, nc, walls)) continue;
        seen.add(k);
        next.push([nr, nc, d + 1]);
      }
    }
    frontier = next;
  }
  return 999;
}

function shortestPath(r, c, goalRow, walls) {
  const prev = new Map();
  const seen = new Set([r + ',' + c]);
  let frontier = [[r, c]];
  let found = null;
  while (frontier.length && !found) {
    const next = [];
    for (const [cr, cc] of frontier) {
      if (cr === goalRow) { found = [cr, cc]; break; }
      for (const [dr, dc] of DIRS) {
        const nr = cr + dr, nc = cc + dc;
        if (!inBoard(nr, nc)) continue;
        const k = nr + ',' + nc;
        if (seen.has(k) || !edgeOpen(cr, cc, nr, nc, walls)) continue;
        seen.add(k);
        prev.set(k, cr + ',' + cc);
        next.push([nr, nc]);
      }
    }
    frontier = next;
  }
  if (!found) return null;
  const path = [];
  let cur = found[0] + ',' + found[1];
  const start = r + ',' + c;
  while (cur) {
    path.unshift(cur.split(',').map(Number));
    if (cur === start) break;
    cur = prev.get(cur);
  }
  return path;
}

function goalOf(seat) { return seat === 0 ? 0 : 8; }

function botChoose(st, easy) {
  const seat = 1;
  const me = st.pawns[seat], opp = st.pawns[1 - seat];
  const myGoal = goalOf(seat);
  const myD = distToGoal(me[0], me[1], myGoal, st.walls);
  if (st.wallsLeft[seat] > 0 && Math.random() < (easy ? 0.18 : 0.55)) {
    let best = null;
    for (let i = 0; i < 70; i += 1) {
      const o = Math.random() < 0.5 ? 'h' : 'v';
      const w = o === 'h' ? { o, x: Math.floor(Math.random() * 8), y: 1 + Math.floor(Math.random() * 8) } : { o, x: 1 + Math.floor(Math.random() * 8), y: Math.floor(Math.random() * 8) };
      if (!canPlaceWall(st.walls, w)) continue;
      const test = st.walls.concat([w]);
      const od = distToGoal(opp[0], opp[1], goalOf(0), test);
      const md = distToGoal(me[0], me[1], myGoal, test);
      if (md >= 999) continue;
      const gain = od - md;
      if (gain > 0 && (!best || gain > best.gain)) best = { w, gain, od };
    }
    if (best && best.od > myD + 1) {
      st.walls.push(best.w);
      st.wallsLeft[seat] -= 1;
      return null; // devor qo‘yildi
    }
  }
  const moves = pawnMoves(me[0], me[1], st.walls, opp);
  if (!moves.length) return null;
  if (easy && Math.random() < 0.45) return moves[Math.floor(Math.random() * moves.length)];
  let bestMove = moves[0], bestD = 999;
  for (const [nr, nc] of moves) {
    const d = distToGoal(nr, nc, myGoal, st.walls);
    if (d < bestD) { bestD = d; bestMove = [nr, nc]; }
  }
  return bestMove;
}

export function init() {
  return { pawns: [[8, 4], [0, 4]], walls: [], wallsLeft: [10, 10], turn: 0, result: null };
}

function validMoves(state, seat) {
  return pawnMoves(state.pawns[seat][0], state.pawns[seat][1], state.walls, state.pawns[1 - seat]);
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let selected = null; // [r,c]
  let wallMode = false;
  let wallOrient = 'h';
  let hoverSlot = null;
  let botTimer = 0;
  let rafId = 0;
  let W = 800, H = 600, DPR = 1;

  const style = document.createElement('style');
  style.textContent = `
    .qd-ui { position:absolute; inset:0; display:flex; flex-direction:column; pointer-events:none; }
    .qd-top { display:flex; justify-content:center; gap:8px; padding:10px 10px 0; flex-wrap:wrap; }
    .qd-btn { pointer-events:auto; border:1px solid rgba(231,185,77,.4); background:linear-gradient(180deg,#1a2230,#10151f); color:#f2e6c8; font-weight:800; font-size:12px; border-radius:12px; padding:9px 13px; cursor:pointer; box-shadow:0 6px 16px rgba(0,0,0,.35); }
    .qd-btn.active { background:linear-gradient(180deg,#f3cc6c,#d9a63e); color:#1a1204; border-color:#f3cc6c; }
    .qd-btn:active { transform:scale(.96); }
    .qd-bottom { position:absolute; left:0; right:0; bottom:0; display:flex; justify-content:center; padding:8px 10px calc(10px + env(safe-area-inset-bottom)); }
    .qd-canvas { position:absolute; inset:0; width:100%; height:100%; display:block; touch-action:none; }
  `;
  document.head.appendChild(style);

  const canvas = document.createElement('canvas');
  canvas.className = 'qd-canvas';
  ctx.root.appendChild(canvas);
  const g = canvas.getContext('2d');

  const ui = document.createElement('div');
  ui.className = 'qd-ui';
  ui.innerHTML = `
    <div class="qd-top">
      <button class="qd-btn" id="qd-wall-btn">🧱 Devor qo‘yish</button>
      <button class="qd-btn" id="qd-orient-btn">↔ Gorizontal</button>
    </div>
    <div class="qd-bottom"><div class="hint" id="qd-hint"></div></div>`;
  ctx.root.appendChild(ui);
  const wallBtn = ui.querySelector('#qd-wall-btn');
  const orientBtn = ui.querySelector('#qd-orient-btn');
  const hint = ui.querySelector('#qd-hint');

  let ox = 0, oy = 0, cell = 60, boardSize = 540;

  function layout() {
    W = ctx.root.clientWidth || 800;
    H = ctx.root.clientHeight || 600;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    const maxW = W - 20;
    const maxH = H - 96;
    boardSize = Math.max(220, Math.min(maxW, maxH));
    cell = boardSize / 9;
    ox = (W - boardSize) / 2;
    oy = 48 + Math.max(0, (H - 56 - boardSize) / 2 - 6);
  }

  function isMyTurn() {
    if (state.result) return false;
    return ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat;
  }
  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function myTurnSeat() {
    if (state.result) return null;
    return isMyTurn() ? mySeat() : 1 - mySeat();
  }

  function updateHint() {
    const seat = mySeat();
    const left = state.wallsLeft[seat];
    if (state.result) {
      hint.innerHTML = 'O‘yin tugadi.';
    } else if (!isMyTurn()) {
      hint.innerHTML = ctx.mode === 'bot' ? '🤖 Bot o‘ylayapti...' : '⏳ Raqib o‘ylayapti...';
    } else if (wallMode) {
      hint.innerHTML = `Devor rejimi: kataklar orasidagi nuqtani bosing · qolgan: <b>${left}</b> ta`;
    } else {
      hint.innerHTML = `Piyodangizni bosing, so‘ng yurish katagini tanlang · Devor: <b>${left}</b> ta`;
    }
    wallBtn.textContent = `🧱 Devor (${left})`;
    wallBtn.classList.toggle('active', wallMode);
    orientBtn.textContent = wallOrient === 'h' ? '↔ Gorizontal' : '↕ Vertikal';
    orientBtn.classList.toggle('active', wallOrient === 'v');
    wallBtn.disabled = !isMyTurn() || left <= 0;
    orientBtn.disabled = !isMyTurn() || left <= 0;
  }

  function rrect(x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function draw(time) {
    if (disposed) return;
    rafId = requestAnimationFrame(draw);
    if (!W || !H) layout();
    const myTurn = isMyTurn();
    const me = mySeat();

    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, W, H);
    // Fon
    const bg = g.createRadialGradient(W * 0.5, H * 0.38, 40, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#13291f'); bg.addColorStop(0.55, '#0a1712'); bg.addColorStop(1, '#04090c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);

    // Stol soyasi
    g.save();
    g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 34; g.shadowOffsetY = 14;
    const fr = cell * 0.34;
    const frame = g.createLinearGradient(ox - fr, oy - fr, ox + boardSize + fr, oy + boardSize + fr);
    frame.addColorStop(0, '#8b5a26'); frame.addColorStop(0.35, '#4a2a12'); frame.addColorStop(0.65, '#2c1708'); frame.addColorStop(1, '#6a3d18');
    g.fillStyle = frame;
    rrect(ox - fr, oy - fr, boardSize + fr * 2, boardSize + fr * 2, cell * 0.42);
    g.fill();
    g.restore();
    // tashqi oltin chiziq
    g.strokeStyle = 'rgba(243,204,108,.55)'; g.lineWidth = 2;
    rrect(ox - fr + 3, oy - fr + 3, boardSize + fr * 2 - 6, boardSize + fr * 2 - 6, cell * 0.38); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3;
    rrect(ox - 2, oy - 2, boardSize + 4, boardSize + 4, cell * 0.12); g.stroke();

    // Kataklar
    for (let r = 0; r < 9; r += 1) {
      for (let c = 0; c < 9; c += 1) {
        const x = ox + c * cell, y = oy + r * cell;
        const light = (r + c) % 2 === 0;
        const tg = g.createLinearGradient(x, y, x + cell, y + cell);
        if (light) { tg.addColorStop(0, '#efe2c2'); tg.addColorStop(1, '#cdb78e'); }
        else { tg.addColorStop(0, '#7a5630'); tg.addColorStop(1, '#4c3118'); }
        g.fillStyle = tg;
        g.fillRect(x + 0.4, y + 0.4, cell - 0.8, cell - 0.8);
        // yengil porlash
        g.fillStyle = 'rgba(255,255,255,.06)';
        g.fillRect(x + 1, y + 1, cell - 2, cell * 0.28);
        // maqsad qatorlari
        if (r === 0) { g.fillStyle = 'rgba(60,190,255,.14)'; g.fillRect(x, y, cell, cell); }
        if (r === 8) { g.fillStyle = 'rgba(255,196,80,.14)'; g.fillRect(x, y, cell, cell); }
      }
    }
    // ichki ramka
    g.strokeStyle = 'rgba(20,10,4,.65)'; g.lineWidth = 2;
    g.strokeRect(ox, oy, boardSize, boardSize);

    // Tanlangan piyoda yurishlari
    const seatNow = mySeat();
    const pawnPos = state.pawns[seatNow];
    if (myTurn && !wallMode && !state.result) {
      const moves = validMoves(state, seatNow);
      for (const [mr, mc] of moves) {
        const cx = ox + mc * cell + cell / 2, cy = oy + mr * cell + cell / 2;
        const pulse = 0.55 + Math.sin(time * 5) * 0.2;
        const rg = g.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.34);
        rg.addColorStop(0, `rgba(255,215,120,${pulse})`); rg.addColorStop(1, 'rgba(255,190,60,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(cx, cy, cell * 0.34, 0, Math.PI * 2); g.fill();
        g.strokeStyle = `rgba(255,215,120,${0.65 + Math.sin(time * 5) * 0.25})`; g.lineWidth = 1.6;
        g.beginPath(); g.arc(cx, cy, cell * 0.19, 0, Math.PI * 2); g.stroke();
      }
    }

    // Devor nomzodlari (rejim yoqilganda)
    if (myTurn && wallMode && state.wallsLeft[seatNow] > 0 && !state.result) {
      for (let gy = 1; gy <= 8; gy += 1) {
        for (let gx = 0; gx <= 7; gx += 1) {
          const w = wallOrient === 'h' ? { o: 'h', x: gx, y: gy } : { o: 'v', x: gy, y: gx };
          if (!canPlaceWall(state.walls, w)) continue;
          // devor qo‘yilgach ikkala o‘yinchiga yo‘l qolishini tekshiramiz
          const test = state.walls.concat([w]);
          if (distToGoal(state.pawns[0][0], state.pawns[0][1], 0, test) > 900) continue;
          if (distToGoal(state.pawns[1][0], state.pawns[1][1], 8, test) > 900) continue;
          const cx = ox + (w.o === 'h' ? w.x + 1 : w.x) * cell;
          const cy = oy + (w.o === 'h' ? w.y : w.y + 1) * cell;
          g.fillStyle = 'rgba(243,204,108,.32)';
          if (w.o === 'h') rrect(cx - cell, cy - cell * 0.1, cell * 2, cell * 0.2, cell * 0.1);
          else rrect(cx - cell * 0.1, cy - cell, cell * 0.2, cell * 2, cell * 0.1);
          g.fill();
        }
      }
      if (hoverSlot && hoverSlot.ok) {
        const w = hoverSlot.w;
        const x1 = ox + w.x * cell, y1 = oy + w.y * cell;
        g.save();
        g.shadowColor = 'rgba(255,205,90,.8)'; g.shadowBlur = 18;
        const wg = g.createLinearGradient(x1, y1, x1 + (w.o === 'h' ? 2 * cell : 0), y1 + (w.o === 'h' ? 0 : 2 * cell));
        wg.addColorStop(0, '#ffe29a'); wg.addColorStop(0.5, '#d69c34'); wg.addColorStop(1, '#ffe29a');
        g.fillStyle = wg;
        if (w.o === 'h') rrect(x1 + 2, y1 - cell * 0.075, 2 * cell - 4, cell * 0.15, cell * 0.075);
        else rrect(x1 - cell * 0.075, y1 + 2, cell * 0.15, 2 * cell - 4, cell * 0.075);
        g.fill(); g.restore();
      }
    }

    // Qo‘yilgan devorlar
    for (const w of state.walls) {
      const x1 = ox + w.x * cell, y1 = oy + w.y * cell;
      const len = 2 * cell;
      g.save();
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
      const wg = g.createLinearGradient(x1, y1, x1 + (w.o === 'h' ? len : 0), y1 + (w.o === 'h' ? 0 : len));
      wg.addColorStop(0, '#ffe6a8'); wg.addColorStop(0.45, '#d59a32'); wg.addColorStop(1, '#8f6218');
      g.fillStyle = wg;
      if (w.o === 'h') rrect(x1 + 3, y1 - cell * 0.085, len - 6, cell * 0.17, cell * 0.085);
      else rrect(x1 - cell * 0.085, y1 + 3, cell * 0.17, len - 6, cell * 0.085);
      g.fill();
      g.restore();
      g.strokeStyle = 'rgba(255,240,190,.65)'; g.lineWidth = 1;
      if (w.o === 'h') { g.beginPath(); g.moveTo(x1 + 8, y1 - cell * 0.035); g.lineTo(x1 + len - 8, y1 - cell * 0.035); g.stroke(); }
      else { g.beginPath(); g.moveTo(x1 - cell * 0.035, y1 + 8); g.lineTo(x1 - cell * 0.035, y1 + len - 8); g.stroke(); }
    }

    // Piyodalar
    for (let seat = 0; seat < 2; seat += 1) {
      const [pr, pc] = state.pawns[seat];
      const cx = ox + pc * cell + cell / 2, cy = oy + pr * cell + cell / 2;
      const rad = cell * 0.3;
      g.save();
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; g.shadowOffsetY = rad * 0.45;
      const pg = g.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
      if (seat === 0) { pg.addColorStop(0, '#fff3c4'); pg.addColorStop(0.35, '#ffc84d'); pg.addColorStop(1, '#8c5a0a'); }
      else { pg.addColorStop(0, '#d6fbff'); pg.addColorStop(0.35, '#32c6ff'); pg.addColorStop(1, '#0a4e78'); }
      g.fillStyle = pg; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.4;
      g.beginPath(); g.arc(cx, cy, rad - 1, Math.PI * 1.05, Math.PI * 1.65); g.stroke();
      g.strokeStyle = seat === me ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.25)'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
      if (seat === me && !state.result) {
        g.strokeStyle = `rgba(255,235,170,${0.5 + Math.sin(time * 4) * 0.3})`; g.lineWidth = 2;
        g.beginPath(); g.arc(cx, cy, rad + 4 + Math.sin(time * 4) * 1.2, 0, Math.PI * 2); g.stroke();
      }
    }
  }

  function eventPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  function slotFromPoint(x, y) {
    const gx = Math.round((x - ox) / cell);
    const gy = Math.round((y - oy) / cell);
    const w = wallOrient === 'h' ? { o: 'h', x: Math.max(0, Math.min(7, gx)), y: Math.max(1, Math.min(8, gy)) } : { o: 'v', x: Math.max(1, Math.min(8, gx)), y: Math.max(0, Math.min(7, gy)) };
    // nuqta devorga yaqinligini tekshiramiz
    const dx = (x - ox) / cell, dy = (y - oy) / cell;
    const near = wallOrient === 'h' ? Math.abs(dy - w.y) < 0.32 && dx > w.x - 0.2 && dx < w.x + 2.2 : Math.abs(dx - w.x) < 0.32 && dy > w.y - 0.2 && dy < w.y + 2.2;
    if (!near) return null;
    const ok = canPlaceWall(state.walls, w) && distToGoal(state.pawns[0][0], state.pawns[0][1], 0, state.walls.concat([w])) < 900 && distToGoal(state.pawns[1][0], state.pawns[1][1], 8, state.walls.concat([w])) < 900;
    return { w, ok };
  }

  function finishIfNeeded() {
    if (!state.result) return;
    ctx.finish(state.result === ctx.seat ? 'win' : 'lose');
  }

  function applyMoveTo(nr, nc) {
    const seat = mySeat();
    state.pawns[seat] = [nr, nc];
    const goal = goalOf(seat);
    if (nr === goal) {
      state.result = seat === 0 ? 'p0' : 'p1';
    } else {
      state.turn = 1 - state.turn;
    }
    selected = null;
    updateHint();
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function applyWall(w) {
    const seat = mySeat();
    if (state.wallsLeft[seat] <= 0) return;
    state.walls.push(w);
    state.wallsLeft[seat] -= 1;
    state.turn = 1 - state.turn;
    wallMode = false; hoverSlot = null;
    updateHint();
    ctx.push(state, state.turn);
    maybeBot();
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1) return;
      const move = botChoose(state, ctx.easy);
      if (move) applyMoveTo(move[0], move[1]);
      else {
        state.turn = 0;
        updateHint();
        ctx.push(state, state.turn);
      }
    }, ctx.easy ? 500 : 800);
  }

  function onPointerMove(e) {
    if (!isMyTurn() || !wallMode) { hoverSlot = null; return; }
    const p = eventPos(e);
    hoverSlot = slotFromPoint(p.x, p.y);
  }
  function onPointerDown(e) {
    e.preventDefault();
    if (!isMyTurn() || state.result) {
      if (state.result) return;
      ctx.toast('Hozir raqibning navbati.');
      return;
    }
    const p = eventPos(e);
    const seat = mySeat();
    if (wallMode) {
      const slot = slotFromPoint(p.x, p.y);
      if (!slot) return;
      if (!slot.ok) { ctx.toast('Bu yerga devor qo‘yib bo‘lmaydi.'); return; }
      applyWall(slot.w);
      return;
    }
    const c = Math.floor((p.x - ox) / cell), r = Math.floor((p.y - oy) / cell);
    if (r < 0 || r > 8 || c < 0 || c > 8) return;
    const moves = validMoves(state, seat);
    if (moves.some(([mr, mc]) => mr === r && mc === c)) {
      applyMoveTo(r, c);
      return;
    }
    if (state.pawns[seat][0] === r && state.pawns[seat][1] === c) {
      selected = [r, c];
      return;
    }
    if (moves.length === 1) {
      applyMoveTo(moves[0][0], moves[0][1]);
    } else if (moves.length) {
      ctx.toast('Yorqin kataklardan birini tanlang.');
    }
  }
  function onKey(e) {
    if (e.key === 'Escape') { wallMode = false; updateHint(); }
  }

  wallBtn.onclick = () => { if (!isMyTurn()) return; wallMode = !wallMode; hoverSlot = null; updateHint(); };
  orientBtn.onclick = () => { if (!isMyTurn()) return; wallOrient = wallOrient === 'h' ? 'v' : 'h'; hoverSlot = null; updateHint(); };
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', layout);
  layout();
  updateHint();
  ctx.setStatus(ctx.mode === 'bot' ? (state.turn === 0 ? 'Sizning yurishingiz' : 'Bot o‘ylayapti...') : (state.turn === ctx.seat ? 'Sizning yurishingiz' : 'Raqib yurishi'), state.turn);
  rafId = requestAnimationFrame(draw);
  maybeBot();

  function syncStatus() {
    const mine = isMyTurn();
    if (state.result) ctx.setStatus(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'Siz yutdingiz!' : 'Raqib yutdi', state.result === 'p0' ? 0 : 1);
    else ctx.setStatus(mine ? 'Sizning yurishingiz' : (ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib yurishi'), state.turn);
    updateHint();
  }

  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      selected = null; wallMode = false; hoverSlot = null;
      syncStatus();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(botTimer);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', layout);
      canvas.remove();
      ui.remove();
      style.remove();
    },
  };
}
