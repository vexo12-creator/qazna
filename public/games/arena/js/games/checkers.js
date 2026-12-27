// Shashka 3D — Three.js yog‘och taxta, donalar, urib olish, bot va onlayn
import { THREE, setupGL, addLights, woodTex } from '../gl.js?v=5';

const ownerOf = (v) => (v === 0 ? -1 : v <= 2 ? 0 : 1);
const isKing = (v) => v === 2 || v === 4;

function inB(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }

function pieceMoves(board, r, c) {
  const v = board[r][c];
  if (!v) return { captures: [], simple: [] };
  const seat = ownerOf(v);
  const dirs = isKing(v) ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] : seat === 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]];
  const captures = [], simple = [];
  for (const [dr, dc] of dirs) {
    const nr = r + dr, nc = c + dc;
    if (!inB(nr, nc)) continue;
    const t = board[nr][nc];
    if (!t) simple.push({ from: [r, c], to: [nr, nc], cap: null });
    else if (ownerOf(t) !== seat) {
      const jr = nr + dr, jc = nc + dc;
      if (inB(jr, jc) && !board[jr][jc]) captures.push({ from: [r, c], to: [jr, jc], cap: [nr, nc] });
    }
  }
  return { captures, simple };
}

function allMoves(board, seat, chain) {
  const caps = [], simple = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if (ownerOf(board[r][c]) !== seat) continue;
      if (chain && (chain[0] !== r || chain[1] !== c)) continue;
      const m = pieceMoves(board, r, c);
      caps.push(...m.captures);
      simple.push(...m.simple);
    }
  }
  if (chain && caps.length) return caps;
  return caps.length ? caps : simple;
}

function applyMove(board, m, seat) {
  const nb = board.map((row) => row.slice());
  let v = nb[m.from[0]][m.from[1]];
  nb[m.from[0]][m.from[1]] = 0;
  if (m.cap) nb[m.cap[0]][m.cap[1]] = 0;
  const [tr, tc] = m.to;
  const king = isKing(v);
  let promoted = false;
  if (!king) {
    if (seat === 0 && tr === 0) { v += 1; promoted = true; }
    if (seat === 1 && tr === 7) { v += 1; promoted = true; }
  }
  nb[tr][tc] = v;
  return { board: nb, promoted };
}

export function init() {
  const board = Array.from({ length: 8 }, () => Array(8).fill(0));
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      if ((r + c) % 2 !== 1) continue;
      if (r < 3) board[r][c] = 3;
      else if (r > 4) board[r][c] = 1;
    }
  }
  return { board, turn: 0, chain: null, result: null };
}

function botPick(state, easy) {
  const seat = 1;
  const moves = allMoves(state.board, seat, state.chain);
  if (!moves.length) return null;
  if (easy && Math.random() < 0.4) return moves[Math.floor(Math.random() * moves.length)];
  const caps = moves.filter((m) => m.cap);
  if (caps.length) {
    // ko‘proq dona yeyishga moyil
    let best = caps[0], bestScore = -1;
    for (const m of caps) {
      const { board } = applyMove(state.board, m, seat);
      let score = 0;
      for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) if (ownerOf(board[r][c]) === 0) score += 1;
      const extra = allMoves(board, seat, m.to).filter((x) => x.cap).length;
      score = score * 2 + extra + Math.random() * 0.3;
      if (bestScore < 0 || score < bestScore) { bestScore = score; best = m; }
    }
    return best;
  }
  let best = moves[0], bestScore = -Infinity;
  for (const m of moves) {
    let score = (m.to[0] - m.from[0]) * 1.5 + Math.random() * 0.9;
    // markazga intilish
    score += (3.5 - Math.abs(m.to[1] - 3.5)) * 0.25;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let selected = null;
  let legal = [];
  let hoverCell = null;
  let botTimer = 0;

  const gl = setupGL(ctx.root, { fov: 36, position: [0, 11.0, 8.8], target: [0, 0, 0.55], exposure: 1.1, bg: 0x06070a });
  const { scene, camera, canvas } = gl;
  addLights(scene, {
    ambient: 0.42, key: 2.3, keyPos: [4, 9, 5],
    spot: [{ pos: [0, 10, 2], intensity: 70, angle: 0.55, target: [0, 0, 0] }],
    points: [{ color: 0xffb668, intensity: 2.2, pos: [-4, 2.2, -3] }, { color: 0x7db7ff, intensity: 2.0, pos: [4, 2.2, -3] }],
  });

  // pol
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5; floor.receiveShadow = true; scene.add(floor);

  // Stol
  const wood = woodTex('#5b3719', '#241206', '#8a5a2b');
  const frameMat = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.42, metalness: 0.08, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.5, 9.2), frameMat);
  base.position.y = -0.28; base.castShadow = true; base.receiveShadow = true; scene.add(base);

  // Oltin burchak bezaklari
  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd8a53c, roughness: 0.2, metalness: 1, clearcoat: 0.6 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.56, 0.55), goldMat);
    cap.position.set(sx * 4.33, -0.26, sz * 4.33);
    cap.castShadow = true; scene.add(cap);
  }
  // maydon
  const lightMat = new THREE.MeshPhysicalMaterial({ color: 0xead9b8, roughness: 0.38, metalness: 0.05, clearcoat: 0.45, clearcoatRoughness: 0.4 });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x4a2c14, roughness: 0.34, metalness: 0.1, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  const tileGeo = new THREE.BoxGeometry(1, 0.1, 1);
  const cells = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const tile = new THREE.Mesh(tileGeo, (r + c) % 2 === 1 ? darkMat : lightMat);
      tile.position.set(c - 3.5, -0.05, r - 3.5);
      tile.receiveShadow = true;
      tile.userData.cell = [r, c];
      scene.add(tile);
      const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, depthWrite: false }));
      hl.rotation.x = -Math.PI / 2; hl.position.set(c - 3.5, 0.015, r - 3.5);
      scene.add(hl);
      cells.push({ tile, hl, r, c });
    }
  }

  // Dona geometriyasi
  const profile = [
    new THREE.Vector2(0, 0), new THREE.Vector2(0.37, 0), new THREE.Vector2(0.41, 0.03), new THREE.Vector2(0.41, 0.09),
    new THREE.Vector2(0.36, 0.15), new THREE.Vector2(0.29, 0.17), new THREE.Vector2(0.24, 0.2), new THREE.Vector2(0, 0.2),
  ];
  const discGeo = new THREE.LatheGeometry(profile, 40);
  const hostMat = new THREE.MeshPhysicalMaterial({ color: 0xb51d2b, roughness: 0.18, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0x3d0409, emissiveIntensity: 0.35 });
  const guestMat = new THREE.MeshPhysicalMaterial({ color: 0xf2e2c2, roughness: 0.2, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 });
  const crownMat = new THREE.MeshPhysicalMaterial({ color: 0xf0b93c, roughness: 0.16, metalness: 1, clearcoat: 0.8 });
  const crownGeo = new THREE.TorusGeometry(0.17, 0.045, 10, 28);

  function makePieceMesh(v) {
    const g = new THREE.Group();
    const seat = ownerOf(v);
    const disc = new THREE.Mesh(discGeo, seat === 0 ? hostMat : guestMat);
    disc.castShadow = true; disc.receiveShadow = true;
    g.add(disc);
    if (isKing(v)) {
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.rotation.x = Math.PI / 2; crown.position.y = 0.24; crown.castShadow = true;
      g.add(crown);
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), crownMat);
        spike.position.set(Math.cos(a) * 0.19, 0.28, Math.sin(a) * 0.19);
        g.add(spike);
      }
    }
    // ichki halqa
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.02, 8, 30), crownMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.175;
    g.add(ring);
    return g;
  }

  const cellPos = (r, c) => new THREE.Vector3(c - 3.5, 0.04, r - 3.5);
  let pieceObjs = []; // {r,c,v,mesh,anim}
  let dying = [];

  function rebuild(anim = null) {
    for (const p of pieceObjs) scene.remove(p.mesh);
    pieceObjs = [];
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const v = state.board[r][c];
        if (!v) continue;
        const mesh = makePieceMesh(v);
        const to = cellPos(r, c);
        mesh.position.copy(to);
        mesh.userData = { r, c, v };
        let animData = null;
        if (anim && anim.to[0] === r && anim.to[1] === c) {
          mesh.position.copy(cellPos(anim.from[0], anim.from[1]));
          mesh.position.y += 0.25;
          animData = { t: 0, dur: 0.26, from: mesh.position.clone(), to: to.clone() };
        }
        if (animData) mesh.userData.anim = animData;
        scene.add(mesh);
        pieceObjs.push({ r, c, v, mesh });
      }
    }
    if (anim && anim.cap) {
      const capMesh = makePieceMesh(anim.capV || (ownerOf(anim.capV) === 0 ? 1 : 3));
      // anim.capV mavjud bo‘lmasa oddiy dona ko‘rinishi
      capMesh.position.copy(cellPos(anim.cap[0], anim.cap[1]));
      capMesh.position.y += 0.06;
      scene.add(capMesh);
      dying.push({ mesh: capMesh, t: 0, dur: 0.34 });
    }
    // highlightlarni yangilash
    for (const cell of cells) {
      const isSel = selected && selected[0] === cell.r && selected[1] === cell.c;
      const isLegal = legal.some((m) => m.to[0] === cell.r && m.to[1] === cell.c);
      cell.hl.material.color.setHex(isSel ? 0x66e0ff : 0xffd166);
      cell.hl.material.opacity = isSel ? 0.4 : isLegal ? 0.55 : cell.hl.material.opacity;
      cell.hl.userData.target = isSel ? 0.38 : isLegal ? 0.5 : 0;
    }
  }

  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    // donalarni tekshiramiz
    const meshes = pieceObjs.map((p) => p.mesh);
    const hits = raycaster.intersectObjects(meshes, true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.v) o = o.parent;
      if (o && o.userData.v) return { piece: [o.userData.r, o.userData.c], cell: [o.userData.r, o.userData.c] };
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) {
      const c = Math.round(pt.x + 3.5), r = Math.round(pt.z + 3.5);
      if (inB(r, c)) return { piece: null, cell: [r, c] };
    }
    return null;
  }

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !state.result && state.turn === mySeat(); }

  function updateStatus() {
    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : 1;
      ctx.setStatus(winSeat === ctx.seat ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi'), winSeat);
      ctx.setStatus(winSeat === ctx.seat ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi'), winSeat);
    } else {
      ctx.setStatus(isMyTurn() ? (state.chain ? 'Urishni davom ettiring!' : 'Sizning yurishingiz') : (ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib yurishi'), state.turn);
    }
    refreshUI();
  }

  function finishIfNeeded() {
    if (!state.result) return;
    ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
  }

  function selectPiece(r, c) {
    const seat = mySeat();
    const moves = allMoves(state.board, seat, state.chain || (state.turn === seat ? null : undefined));
    const mine = moves.filter((m) => m.from[0] === r && m.from[1] === c);
    selected = [r, c];
    legal = mine;
    rebuild();
    refreshUI();
  }

  function doMove(m) {
    const seat = state.turn;
    const capV = m.cap ? state.board[m.cap[0]][m.cap[1]] : 0;
    const anim = { from: m.from, to: m.to, cap: m.cap, capV };
    const { board, promoted } = applyMove(state.board, m, seat);
    state.board = board;
    // keyingi zanjirli urish bormi?
    let chain = null;
    let nextTurn = 1 - seat;
    if (m.cap) {
      const further = pieceMoves(board, m.to[0], m.to[1]).captures;
      if (further.length) { chain = m.to; nextTurn = seat; }
    }
    state.chain = chain;
    state.turn = nextTurn;
    if (!chain) {
      // raqibning yurishi bormi?
      const oppMoves = allMoves(state.board, nextTurn, null);
      let oppPieces = 0;
      for (let r = 0; r < 8; r += 1) for (let c = 0; c < 8; c += 1) if (ownerOf(state.board[r][c]) === nextTurn) oppPieces += 1;
      if (!oppPieces || !oppMoves.length) state.result = nextTurn === 0 ? 'p1' : 'p0';
    }
    selected = chain ? [chain[0], chain[1]] : null;
    legal = chain ? allMoves(state.board, seat, chain) : [];
    rebuild(anim);
    if (promoted) ctx.toast('Shoh bo‘ldi! 👑');
    updateStatus();
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function onPointerDown(e) {
    e.preventDefault();
    if (state.result) return;
    if (!isMyTurn()) { ctx.toast('Hozir raqibning navbati.'); return; }
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return;
    const seat = mySeat();
    const [r, c] = hit.cell;
    // urish yoki yurish katagiga bosildi
    const target = legal.find((m) => m.to[0] === r && m.to[1] === c);
    if (target) { doMove(target); return; }
    if (state.chain) {
      ctx.toast('Urishni davom ettiring!');
      return;
    }
    if (ownerOf(state.board[r][c]) === seat) {
      selectPiece(r, c);
      const moves = legal.length;
      if (moves === 0) ctx.toast('Bu dona yura olmaydi.');
      return;
    }
    if (selected) { selected = null; legal = []; rebuild(); refreshUI(); }
  }
  function onPointerMove(e) {
    if (!isMyTurn()) { canvas.style.cursor = 'default'; return; }
    const hit = pick(e.clientX, e.clientY);
    hoverCell = hit ? hit.cell : null;
    canvas.style.cursor = hit ? 'pointer' : 'default';
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result) return;
    if (state.turn !== 1) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1) return;
      const m = botPick(state, ctx.easy);
      if (!m) {
        state.result = 'p0';
        updateStatus();
        finishIfNeeded();
        return;
      }
      doMove(m);
    }, ctx.easy ? 450 : 700);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  // hud
  const ui = document.createElement('div');
  ui.className = 'stage-ui';
  ui.innerHTML = `<div class="hint" id="chint">Dona tanlang, oltin katakka yuring. Urish majburiy: qizil donani sakrab oling.</div>`;
  ctx.root.appendChild(ui);
  const chint = ui.querySelector('#chint');
  function refreshUI() {
    if (state.result) chint.textContent = 'O‘yin tugadi.';
    else if (!isMyTurn()) chint.textContent = ctx.mode === 'bot' ? '🤖 Bot o‘ylayapti...' : '⏳ Raqib o‘ylayapti...';
    else if (state.chain) chint.innerHTML = '<b>Urishni davom ettiring!</b> Yana sakrab olishingiz mumkin.';
    else if (legal.length) chint.innerHTML = `Yurishni tanlang: <b>${legal.length}</b> variant`;
    else chint.innerHTML = 'Dona tanlang. Urish bo‘lsa, u majburiy.';
  }

  gl.onFrame((dt, time) => {
    const aspect = camera.aspect || 1;
    const vf = (2 * Math.atan(0.56 / Math.max(0.5, aspect)) * 180) / Math.PI;
    const nf = Math.min(78, Math.max(30, vf));
    if (Math.abs(nf - camera.fov) > 0.05) { camera.fov = nf; camera.updateProjectionMatrix(); }
    camera.position.x = Math.sin(time * 0.16) * 0.35;
    camera.lookAt(0, 0, 0.55);
    for (const p of pieceObjs) {
      const a = p.mesh.userData.anim;
      if (a) {
        a.t = Math.min(1, a.t + dt / a.dur);
        const k = a.t * a.t * (3 - 2 * a.t);
        p.mesh.position.lerpVectors(a.from, a.to, k);
        p.mesh.position.y = 0.04 + Math.sin(Math.PI * k) * 0.5;
        if (a.t >= 1) delete p.mesh.userData.anim;
      }
    }
    for (let i = dying.length - 1; i >= 0; i -= 1) {
      const d = dying[i];
      d.t = Math.min(1, d.t + dt / d.dur);
      const s = Math.max(0.001, 1 - d.t);
      d.mesh.scale.setScalar(s);
      d.mesh.rotation.z = d.t * 4;
      d.mesh.position.y = 0.1 + d.t * 0.5;
      if (d.t >= 1) { scene.remove(d.mesh); dying.splice(i, 1); }
    }
    for (const cell of cells) {
      const want = cell.hl.userData.target || 0;
      cell.hl.material.opacity += (want - cell.hl.material.opacity) * Math.min(1, dt * 12);
      if (want > 0) cell.hl.material.opacity = Math.min(want, cell.hl.material.opacity + 0.02) * (0.75 + Math.sin(time * 5) * 0.22);
    }
  });

  rebuild();
  updateStatus();
  maybeBot();

  window.__arenaChk = {
    cellScreen: (r, c) => {
      const v = cellPos(r, c).clone().project(camera);
      const rect = canvas.getBoundingClientRect();
      return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
    },
    state: () => ({ board: state.board, turn: state.turn, chain: state.chain, result: state.result, selected, legal: legal.map((m) => m.to) }),
  };
  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      selected = null;
      legal = [];
      rebuild();
      updateStatus();
      finishIfNeeded();
      maybeBot();
    },
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      ui.remove();
      gl.dispose();
    },
  };
}
