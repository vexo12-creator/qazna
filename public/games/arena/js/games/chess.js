// Shaxmat 3D — Three.js marmar/yog‘och taxta, haqiqiy figuralar, chess.js qoidalari, bot va onlayn
import { THREE, setupGL, addLights, woodTex } from '../gl.js?v=5';

const FILES = 'abcdefgh';
const PIECE_VAL = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };

function sqName(row, col) { return FILES[col] + (8 - row); }
function sqPos(row, col) { return new THREE.Vector3(col - 3.5, 0, row - 3.5); }

function pieceValue(game) {
  let s = 0;
  const b = game.board();
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = b[r][c];
      if (!p) continue;
      let v = PIECE_VAL[p.type] || 0;
      // markazga yaqinlik bonusi
      const center = (3.5 - Math.abs(r - 3.5)) + (3.5 - Math.abs(c - 3.5));
      v += center * 0.035 * (p.type === 'p' ? 1.6 : 0.5);
      s += p.color === 'w' ? v : -v;
    }
  }
  return s;
}

function botMove(game, easy) {
  const color = game.turn();
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  const randomPick = () => moves[Math.floor(Math.random() * moves.length)];
  if (easy && Math.random() < 0.45) return randomPick();
  // 1 qatlam: darhol eng yaxshi material olish
  if (easy) {
    let best = moves[0], bestV = -Infinity;
    for (const m of moves) {
      game.move({ from: m.from, to: m.to, promotion: 'q' });
      const v = pieceValue(game) * (color === 'w' ? 1 : -1);
      game.undo();
      if (v > bestV) { bestV = v; best = m; }
    }
    return best;
  }
  // 2 qatlamli minimaks (alfa-beta)
  function quiesceVal() {
    if (game.in_checkmate()) return game.turn() === 'w' ? -9000 : 9000;
    if (game.in_draw() || game.in_stalemate()) return 0;
    return pieceValue(game);
  }
  let best = moves[0], bestScore = color === 'w' ? -Infinity : Infinity;
  for (const m of moves) {
    game.move({ from: m.from, to: m.to, promotion: 'q' });
    let score;
    if (game.game_over()) score = quiesceVal();
    else if (game.in_check()) {
      score = quiesceVal() + (color === 'w' ? 0.4 : -0.4);
    } else {
      const replies = game.moves({ verbose: true });
      const opp = game.turn();
      score = opp === 'w' ? -Infinity : Infinity;
      for (const r of replies) {
        game.move({ from: r.from, to: r.to, promotion: 'q' });
        let v = pieceValue(game) + (Math.random() - 0.5) * 0.06;
        if (game.in_checkmate()) v = game.turn() === 'w' ? -9000 : 9000;
        game.undo();
        if (opp === 'w' ? v > score : v < score) score = v;
      }
      if (!Number.isFinite(score)) score = pieceValue(game);
    }
    game.undo();
    if (color === 'w' ? score > bestScore : score < bestScore) { bestScore = score; best = m; }
  }
  return best;
}

export function init() {
  const g = new window.Chess();
  return { fen: g.fen(), result: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let game = new window.Chess();
  game.load(state.fen);
  let selected = null;
  let legal = [];
  let botTimer = 0;
  let busy = false;

  const myColor = ctx.seat === 0 ? 'w' : 'b';
  const botColor = ctx.mode === 'bot' ? 'b' : null;

  const gl = setupGL(ctx.root, { fov: 36, position: [0, 10.4, 9.8], target: [0, 0.25, 0.5], exposure: 1.12, bg: 0x06070b });
  const { scene, camera, canvas } = gl;
  addLights(scene, {
    ambient: 0.4, key: 2.1, keyPos: [4, 10, 6],
    spot: [
      { pos: [-3, 9, 3], intensity: 60, angle: 0.5, target: [0, 0, 0] },
      { pos: [3, 9, 3], intensity: 60, angle: 0.5, target: [0, 0, 0] },
    ],
    points: [{ color: 0xffcf99, intensity: 2.4, pos: [-6, 3, -5] }, { color: 0x8fc2ff, intensity: 2.0, pos: [6, 3, -5] }],
  });

  // pol va stol
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.95, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.62; floor.receiveShadow = true; scene.add(floor);

  const wood = woodTex('#3e2412', '#170b04', '#6b3e1d');
  const frameMat = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.35, metalness: 0.12, clearcoat: 0.65, clearcoatRoughness: 0.3 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.62, 9.7), frameMat);
  base.position.y = -0.33; base.castShadow = true; base.receiveShadow = true; scene.add(base);

  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xd8a53c, roughness: 0.18, metalness: 1, clearcoat: 0.7 });
  for (const [sx, sz, w, d] of [[0, 4.73, 9.78, 0.09], [0, -4.73, 9.78, 0.09], [4.73, 0, 0.09, 9.78], [-4.73, 0, 0.09, 9.78]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), goldMat);
    bar.position.set(sx, -0.01, sz); bar.castShadow = true; scene.add(bar);
  }

  const lightMat = new THREE.MeshPhysicalMaterial({ color: 0xece0c8, roughness: 0.32, metalness: 0.04, clearcoat: 0.55, clearcoatRoughness: 0.3 });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x3b2413, roughness: 0.3, metalness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.28 });
  const tileGeo = new THREE.BoxGeometry(1, 0.12, 1);
  const squares = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const sq = new THREE.Mesh(tileGeo, (r + c) % 2 === 0 ? lightMat : darkMat);
      sq.position.set(c - 3.5, -0.06, r - 3.5);
      sq.receiveShadow = true;
      sq.userData.square = [r, c];
      scene.add(sq);
      const hl = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, depthWrite: false }));
      hl.rotation.x = -Math.PI / 2; hl.position.set(c - 3.5, 0.012, r - 3.5);
      scene.add(hl);
      const marker = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.22, 28), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      marker.rotation.x = -Math.PI / 2; marker.position.set(c - 3.5, 0.025, r - 3.5);
      scene.add(marker);
      squares.push({ mesh: sq, hl, marker, row: r, col: c });
    }
  }

  // figuralar geometriyasi
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xf1e7d3, roughness: 0.2, metalness: 0.06, clearcoat: 1, clearcoatRoughness: 0.14, sheen: 0.35, sheenColor: 0xfff2dd });
  const blackMat = new THREE.MeshPhysicalMaterial({ color: 0x15171d, roughness: 0.17, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.25, sheenColor: 0x5b6b85 });
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const lathe = (pts, seg = 36) => new THREE.LatheGeometry(pts, seg);
  const basePts = (topR) => [V2(0, 0), V2(0.27, 0), V2(0.285, 0.025), V2(0.285, 0.07), V2(0.25, 0.11), V2(0.2, 0.125), V2(topR, 0.15)];
  const geos = {
    p: lathe([...basePts(0.11), V2(0.09, 0.22), V2(0.075, 0.36), V2(0.11, 0.44), V2(0.14, 0.47), V2(0.12, 0.5), V2(0.06, 0.52), V2(0, 0.53)]),
    r: lathe([...basePts(0.135), V2(0.13, 0.2), V2(0.125, 0.52), V2(0.18, 0.56), V2(0.19, 0.68), V2(0.14, 0.68), V2(0.13, 0.62), V2(0, 0.62)]),
    b: lathe([...basePts(0.115), V2(0.1, 0.26), V2(0.075, 0.44), V2(0.105, 0.5), V2(0.1, 0.53), V2(0.145, 0.63), V2(0.135, 0.71), V2(0.07, 0.8), V2(0.025, 0.86), V2(0, 0.875)]),
    q: lathe([...basePts(0.12), V2(0.095, 0.26), V2(0.075, 0.46), V2(0.12, 0.53), V2(0.1, 0.56), V2(0.17, 0.66), V2(0.2, 0.74), V2(0.13, 0.75), V2(0.07, 0.68), V2(0, 0.69)]),
    k: lathe([...basePts(0.125), V2(0.1, 0.28), V2(0.08, 0.5), V2(0.13, 0.58), V2(0.12, 0.62), V2(0.18, 0.72), V2(0.17, 0.77), V2(0.1, 0.72), V2(0, 0.73)]),
  };
  const sphereGeo = new THREE.SphereGeometry(0.125, 24, 20);
  const smallSphere = new THREE.SphereGeometry(0.045, 12, 10);
  const crewGeo = new THREE.BoxGeometry(0.08, 0.1, 0.08);
  const crossV = new THREE.BoxGeometry(0.055, 0.26, 0.055);
  const crossH = new THREE.BoxGeometry(0.16, 0.055, 0.055);

  // Knight silueti
  const knightGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.17, 0); s.lineTo(0.17, 0); s.lineTo(0.19, 0.09); s.lineTo(0.12, 0.2);
    s.lineTo(0.16, 0.36); s.lineTo(0.21, 0.56); s.lineTo(0.14, 0.56); s.lineTo(0.03, 0.44);
    s.lineTo(-0.07, 0.52); s.lineTo(-0.2, 0.68); s.lineTo(-0.3, 0.62); s.lineTo(-0.26, 0.5);
    s.lineTo(-0.17, 0.4); s.lineTo(-0.23, 0.32); s.lineTo(-0.2, 0.24); s.lineTo(-0.1, 0.2);
    s.lineTo(-0.19, 0.09); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 8 });
    g.translate(0, 0.01, -0.08);
    return g;
  })();

  function makePiece(type, color) {
    const mat = color === 'w' ? whiteMat : blackMat;
    const g = new THREE.Group();
    const add = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
    if (type === 'n') {
      add(new THREE.Mesh(knightGeo, mat));
      const base = add(new THREE.Mesh(lathe([...basePts(0.16), V2(0.16, 0.16), V2(0, 0.16)]), mat));
      base.position.y = 0;
    } else {
      add(new THREE.Mesh(geos[type], mat));
      if (type === 'p') { const h = add(new THREE.Mesh(sphereGeo, mat)); h.position.y = 0.58; }
      if (type === 'r') {
        for (let k = 0; k < 5; k += 1) {
          const a = (k / 5) * Math.PI * 2;
          const m = add(new THREE.Mesh(crewGeo, mat));
          m.position.set(Math.cos(a) * 0.15, 0.72, Math.sin(a) * 0.15);
        }
      }
      if (type === 'b') { const t = add(new THREE.Mesh(smallSphere, mat)); t.position.y = 0.9; }
      if (type === 'q') {
        for (let k = 0; k < 7; k += 1) {
          const a = (k / 7) * Math.PI * 2;
          const m = add(new THREE.Mesh(smallSphere, mat));
          m.position.set(Math.cos(a) * 0.17, 0.79, Math.sin(a) * 0.17);
        }
        const c = add(new THREE.Mesh(smallSphere, mat)); c.position.y = 0.84; c.scale.setScalar(1.3);
      }
      if (type === 'k') {
        const a = add(new THREE.Mesh(crossV, mat)); a.position.y = 0.92;
        const b = add(new THREE.Mesh(crossH, mat)); b.position.y = 0.93;
      }
    }
    g.userData = { type, color };
    return g;
  }

  let pieces = []; // {row,col,type,color,mesh,anim}
  let dying = [];

  function rebuild(anim = null) {
    for (const p of pieces) scene.remove(p.mesh);
    pieces = [];
    const board = game.board();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const p = board[r][c];
        if (!p) continue;
        const mesh = makePiece(p.type, p.color);
        const name = sqName(r, c);
        const to = sqPos(r, c);
        mesh.position.copy(to);
        let animData = null;
        if (anim && anim.to === name) {
          const f = squareToRowCol(anim.from);
          if (f) {
            mesh.position.copy(sqPos(f[0], f[1]));
            animData = { t: 0, dur: 0.3, from: mesh.position.clone(), to: to.clone() };
            mesh.userData.anim = animData;
          }
        }
        mesh.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
        scene.add(mesh);
        pieces.push({ row: r, col: c, type: p.type, color: p.color, mesh });
      }
    }
    if (anim && anim.captured) {
      const capPos = anim.capSquare ? squareToRowCol(anim.capSquare) : squareToRowCol(anim.to);
      if (capPos) {
        const cap = makePiece(anim.captured.type, anim.captured.color);
        cap.position.copy(sqPos(capPos[0], capPos[1]));
        cap.position.y += 0.05;
        scene.add(cap);
        dying.push({ mesh: cap, t: 0, dur: 0.4 });
      }
    }
    // belgilash
    for (const s of squares) {
      const sel = selected && selected[0] === s.row && selected[1] === s.col;
      const leg = legal.some((m) => m.to === sqName(s.row, s.col));
      s.hl.userData.target = sel ? 0.42 : leg && !pieceAt(sqName(s.row, s.col)) ? 0.28 : 0;
      s.marker.userData.target = leg ? 0.9 : 0;
      s.marker.material.color.setHex(pieceAt(sqName(s.row, s.col)) ? 0xff8c5a : 0xffd166);
    }
  }

  function squareToRowCol(sq) {
    if (!sq || sq.length < 2) return null;
    const c = FILES.indexOf(sq[0]);
    const r = 8 - Number(sq[1]);
    if (c < 0 || r < 0 || r > 7) return null;
    return [r, c];
  }

  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  function pickSquare(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    // avval figuralarni tekshiramiz
    const hits = raycaster.intersectObjects(pieces.map((p) => p.mesh), true);
    for (const h of hits) {
      let o = h.object;
      while (o && !o.userData.type) o = o.parent;
      if (o && o.userData.type) {
        const r = Math.round(o.position.z + 3.5), c = Math.round(o.position.x + 3.5);
        if (r >= 0 && r <= 7 && c >= 0 && c <= 7) return [r, c];
      }
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pt = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, pt)) {
      const c = Math.round(pt.x + 3.5), r = Math.round(pt.z + 3.5);
      if (r >= 0 && r <= 7 && c >= 0 && c <= 7) return [r, c];
    }
    return null;
  }

  function pieceAt(name) {
    const rc = squareToRowCol(name);
    if (!rc) return null;
    return game.board()[rc[0]][rc[1]];
  }

  function myTurn() {
    if (state.result) return false;
    return game.turn() === (ctx.mode === 'bot' ? 'w' : myColor);
  }

  function finishIfNeeded() {
    if (!state.result) return;
    if (state.result === 'draw') ctx.finish('draw');
    else ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
  }

  function evaluateResult() {
    if (!game.game_over()) return null;
    if (game.in_checkmate()) {
      // yurish navbati qolgan tomon mot bo‘ldi
      const winner = game.turn() === 'w' ? 'b' : 'w';
      return winner === 'w' ? 'p0' : 'p1';
    }
    return 'draw';
  }

  function updateStatus() {
    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : state.result === 'p1' ? 1 : -1;
      const txt = winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi');
      ctx.setStatus(txt, winSeat < 0 ? null : winSeat);
      ctx.setStatus(txt, winSeat < 0 ? null : winSeat);
    } else {
      const mine = myTurn();
      const chk = game.in_check() ? ' · SHOH!' : '';
      ctx.setStatus((mine ? 'Sizning yurishingiz' : (ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib yurishi')) + chk, game.turn() === 'w' ? 0 : 1);
    }
    refreshUI();
  }

  function doMove(from, to) {
    let mv;
    try {
      mv = game.move({ from, to, promotion: 'q' });
    } catch {
      mv = null;
    }
    if (!mv) return false;
    const anim = { from, to, captured: null, capSquare: to };
    if (mv.captured) {
      anim.captured = { type: mv.captured, color: mv.color === 'w' ? 'b' : 'w' };
      if (mv.flags && mv.flags.includes('e')) {
        const tRow = 8 - Number(to[1]);
        anim.capSquare = to[0] + (8 - tRow + (mv.color === 'w' ? -1 : 1));
      } else {
        anim.capSquare = to;
      }
    }
    selected = null;
    legal = [];
    state.fen = game.fen();
    state.result = evaluateResult();
    rebuild(anim);
    if (mv.flags && mv.flags.includes('p')) ctx.toast('Farzinga aylantirildi 👑');
    updateStatus();
    ctx.push(state, game.turn() === 'w' ? 0 : 1);
    finishIfNeeded();
    if (ctx.mode === 'bot' && !state.result) maybeBot();
    return true;
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result) return;
    if (game.turn() !== 'b') return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || game.turn() !== 'b' || busy) return;
      busy = true;
      try {
        const m = botMove(game, ctx.easy);
        if (!m) { state.result = evaluateResult() || 'draw'; updateStatus(); finishIfNeeded(); return; }
        busy = false;
        doMove(m.from, m.to);
      } catch (e) {
        busy = false;
        console.error(e);
      }
    }, 350);
  }

  function onPointerDown(e) {
    e.preventDefault();
    if (busy || state.result) return;
    if (!myTurn()) { ctx.toast('Hozir raqibning navbati.'); return; }
    const pick = pickSquare(e.clientX, e.clientY);
    if (!pick) return;
    const [r, c] = pick;
    const name = sqName(r, c);
    const target = legal.find((m) => m.to === name);
    if (target) {
      const promo = target.promotion ? 'q' : undefined;
      doMove(selected ? sqName(selected[0], selected[1]) : target.from, name, promo);
      return;
    }
    const sq = pieceAt(name);
    if (sq && sq.color === game.turn()) {
      selected = [r, c];
      legal = game.moves({ square: name, verbose: true });
      rebuild();
      refreshUI();
      if (!legal.length) ctx.toast('Bu figura yura olmaydi.');
      return;
    }
    if (selected) { selected = null; legal = []; rebuild(); refreshUI(); }
  }
  function onPointerMove(e) {
    if (state.result || !myTurn()) { canvas.style.cursor = 'default'; return; }
    canvas.style.cursor = pickSquare(e.clientX, e.clientY) ? 'pointer' : 'default';
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);

  const ui = document.createElement('div');
  ui.className = 'stage-ui';
  ui.innerHTML = `<div class="hint" id="chint">Figurangizni tanlab, oltin nuqtali katakka yuring.</div>`;
  ctx.root.appendChild(ui);
  const chint = ui.querySelector('#chint');
  function refreshUI() {
    if (state.result) chint.textContent = 'O‘yin tugadi.';
    else if (!myTurn()) chint.textContent = ctx.mode === 'bot' ? '🤖 Bot o‘ylayapti...' : '⏳ Raqib o‘ylayapti...';
    else if (legal.length) chint.innerHTML = `Yurishni tanlang: <b>${legal.length}</b> variant`;
    else chint.innerHTML = 'Figurangizni bosing — mumkin bo‘lgan yurishlar oltin bilan belgilanadi.';
  }

  gl.onFrame((dt, time) => {
    const aspect = camera.aspect || 1;
    const vf = (2 * Math.atan(0.48 / Math.max(0.5, aspect)) * 180) / Math.PI;
    const nf = Math.min(76, Math.max(30, vf));
    if (Math.abs(nf - camera.fov) > 0.05) { camera.fov = nf; camera.updateProjectionMatrix(); }
    camera.position.x = Math.sin(time * 0.14) * 0.35;
    camera.position.y = 10.4 + Math.sin(time * 0.2) * 0.08;
    camera.lookAt(0, 0.25, 0.55);
    for (const p of pieces) {
      const a = p.mesh.userData.anim;
      if (a) {
        a.t = Math.min(1, a.t + dt / a.dur);
        const k = a.t * a.t * (3 - 2 * a.t);
        p.mesh.position.lerpVectors(a.from, a.to, k);
        p.mesh.position.y = Math.sin(Math.PI * k) * 0.42;
        if (a.t >= 1) delete p.mesh.userData.anim;
      }
    }
    for (let i = dying.length - 1; i >= 0; i -= 1) {
      const d = dying[i];
      d.t = Math.min(1, d.t + dt / d.dur);
      const s = Math.max(0.001, 1 - d.t);
      d.mesh.scale.setScalar(s);
      d.mesh.rotation.y = d.t * 2.5;
      d.mesh.position.y = 0.05 + d.t * 0.35;
      if (d.t >= 1) { scene.remove(d.mesh); dying.splice(i, 1); }
    }
    for (const s of squares) {
      const want = s.hl.userData.target || 0;
      s.hl.material.opacity += (want - s.hl.material.opacity) * Math.min(1, dt * 12);
      const mw = s.marker.userData.target || 0;
      const pulse = mw ? 0.75 + Math.sin(time * 5) * 0.2 : 0;
      s.marker.material.opacity += (Math.min(1, mw * pulse) - s.marker.material.opacity) * Math.min(1, dt * 12);
    }
  });

  rebuild();
  updateStatus();
  maybeBot();

  window.__arenaChess = {
    sqScreen: (sq) => {
      const rc = squareToRowCol(sq);
      if (!rc) return null;
      const v = sqPos(rc[0], rc[1]).clone().project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
    },
    state: () => ({ fen: state.fen, result: state.result, turn: game.turn() }),
  };
  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      game = new window.Chess();
      game.load(state.fen);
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
