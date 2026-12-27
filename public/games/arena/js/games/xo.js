// X-O 3D — Three.js taxta, metall X va O, minimaks bot, onlayn sinxron
import { THREE, setupGL, addLights } from '../gl.js?v=5';

const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

function winnerOf(cells) {
  for (const [a, b, c] of LINES) if (cells[a] && cells[a] === cells[b] && cells[a] === cells[c]) return { winner: cells[a], line: [a, b, c] };
  if (cells.every((v) => v)) return { winner: 'draw', line: null };
  return null;
}

function minimax(cells, me, turn, depth) {
  const w = winnerOf(cells);
  if (w) {
    if (w.winner === 'draw') return { score: 0, move: -1 };
    return { score: w.winner === me ? 10 - depth : depth - 10, move: -1 };
  }
  let best = { score: turn === me ? -Infinity : Infinity, move: -1 };
  for (let i = 0; i < 9; i += 1) {
    if (cells[i]) continue;
    cells[i] = turn + 1;
    const r = minimax(cells, me, 1 - turn, depth + 1);
    cells[i] = 0;
    if (turn === me ? r.score > best.score : r.score < best.score) best = { score: r.score, move: i };
  }
  return best;
}

function botPick(cells, easy) {
  const empty = [];
  for (let i = 0; i < 9; i += 1) if (!cells[i]) empty.push(i);
  if (!empty.length) return -1;
  if (easy && Math.random() < 0.5) return empty[Math.floor(Math.random() * empty.length)];
  return minimax(cells.slice(), 2, 1, 0).move;
}

export function init() {
  return { cells: Array(9).fill(0), turn: 0, result: null, line: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let busy = false;
  const timers = [];
  const late = (fn, ms) => { const t = setTimeout(() => { if (!disposed) fn(); }, ms); timers.push(t); };

  const gl = setupGL(ctx.root, { fov: 38, position: [0, 5.6, 4.9], target: [0, 0, 0.15], exposure: 1.12, bg: 0x05070c });
  const { scene, camera, canvas } = gl;

  addLights(scene, { ambient: 0.5, key: 2.1, keyPos: [3.5, 7, 4.5], spot: [{ pos: [0, 7, 1.5], intensity: 55, angle: 0.6, target: [0, 0, 0] }], points: [{ color: 0xff5a5a, intensity: 2.2, pos: [-2.5, 1.4, -1.8] }, { color: 0x4fd8ff, intensity: 2.4, pos: [2.5, 1.4, -1.8] }] });

  // Stol (stolcha) va taxta
  const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.92, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5; floor.receiveShadow = true; scene.add(floor);

  const baseMat = new THREE.MeshPhysicalMaterial({ color: 0x0e1420, roughness: 0.28, metalness: 0.55, clearcoat: 0.7, clearcoatRoughness: 0.22 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.34, 3.75), baseMat);
  base.position.y = -0.2; base.castShadow = true; base.receiveShadow = true; scene.add(base);

  const trimMat = new THREE.MeshPhysicalMaterial({ color: 0xd8a53c, roughness: 0.22, metalness: 1, clearcoat: 0.6 });
  for (const [sx, sz] of [[0, 1.9], [0, -1.9], [1.9, 0], [-1.9, 0]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(sx ? 0.07 : 3.9, 0.07, sz ? 0.07 : 3.9), trimMat);
    bar.position.set(sx, 0.0, sz);
    bar.castShadow = true;
    scene.add(bar);
  }

  const tileGeo = new THREE.BoxGeometry(1.02, 0.085, 1.02);
  const tileMats = [
    new THREE.MeshPhysicalMaterial({ color: 0x172234, roughness: 0.32, metalness: 0.35, clearcoat: 0.55, clearcoatRoughness: 0.3 }),
    new THREE.MeshPhysicalMaterial({ color: 0x1d2a40, roughness: 0.3, metalness: 0.38, clearcoat: 0.65, clearcoatRoughness: 0.25 }),
  ];
  const tiles = [];
  const glowGeo = new THREE.PlaneGeometry(1.02, 1.02);
  const xMat = new THREE.MeshPhysicalMaterial({ color: 0xff3b55, roughness: 0.16, metalness: 0.85, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0x5a0612, emissiveIntensity: 0.9 });
  const oMat = new THREE.MeshPhysicalMaterial({ color: 0x26c8ff, roughness: 0.14, metalness: 0.7, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0x063d55, emissiveIntensity: 0.9 });

  for (let i = 0; i < 9; i += 1) {
    const r = Math.floor(i / 3), c = i % 3;
    const tile = new THREE.Mesh(tileGeo, tileMats[(r + c) % 2]);
    tile.position.set((c - 1) * 1.1, 0.01, (r - 1) * 1.1);
    tile.receiveShadow = true; tile.castShadow = true;
    tile.userData.idx = i;
    scene.add(tile);
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(tile.position.x, 0.06, tile.position.z);
    scene.add(glow);
    tiles.push({ tile, glow, piece: null, anim: 0, hover: false });
  }

  // X va O geometriyalari
  const xBarGeo = new THREE.BoxGeometry(0.7, 0.085, 0.155);
  const oGeo = new THREE.TorusGeometry(0.28, 0.078, 18, 44);
  function makePiece(who) {
    const g = new THREE.Group();
    if (who === 1) {
      const a = new THREE.Mesh(xBarGeo, xMat); a.rotation.y = Math.PI / 4;
      const b = new THREE.Mesh(xBarGeo, xMat); b.rotation.y = -Math.PI / 4;
      a.castShadow = b.castShadow = true;
      g.add(a, b);
      g.position.y = 0.12;
    } else {
      const o = new THREE.Mesh(oGeo, oMat);
      o.rotation.x = Math.PI / 2; o.castShadow = true;
      g.add(o);
      g.position.y = 0.13;
    }
    return g;
  }

  // G'olib chizig'i
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.92 });
  const winLine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 12), lineMat);
  winLine.visible = false;
  scene.add(winLine);

  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();

  function setTurnStatus() {
    const mine = ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat;
    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : state.result === 'p1' ? 1 : -1;
      ctx.setStatus(winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : (ctx.mode === 'bot' ? 'Bot yutdi' : 'Raqib yutdi'), winSeat);
    } else {
      ctx.setStatus(mine ? 'Sizning navbatingiz' : (ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib o‘ylayapti...'), state.turn);
    }
  }

  function showWinLine(line) {
    if (!line) { winLine.visible = false; return; }
    const a = tiles[line[0]].tile.position, c = tiles[line[2]].tile.position;
    const mid = new THREE.Vector3((a.x + c.x) / 2, 0.22, (a.z + c.z) / 2);
    const len = Math.hypot(c.x - a.x, c.z - a.z) + 0.5;
    winLine.position.copy(mid);
    winLine.scale.set(1, len, 1);
    winLine.rotation.set(Math.PI / 2, 0, 0);
    winLine.rotation.z = Math.atan2(c.x - a.x, c.z - a.z);
    winLine.visible = true;
  }

  function syncPieces(animate = true) {
    for (let i = 0; i < 9; i += 1) {
      const t = tiles[i];
      const v = state.cells[i];
      if (v && !t.piece) {
        const p = makePiece(v);
        p.position.x = t.tile.position.x; p.position.z = t.tile.position.z;
        if (animate) { p.scale.setScalar(0.01); t.anim = 1; }
        scene.add(p);
        t.piece = p;
      } else if (!v && t.piece) {
        scene.remove(t.piece);
        t.piece = null;
      }
    }
    showWinLine(state.line);
  }

  function finishIfNeeded() {
    if (!state.result) return;
    if (state.result === 'draw') ctx.finish('draw');
    else {
      const winSeat = state.result === 'p0' ? 0 : 1;
      ctx.finish(winSeat === ctx.seat ? 'win' : 'lose');
    }
  }

  function applyMove(idx) {
    if (state.result || state.cells[idx]) return false;
    const who = state.turn + 1;
    state.cells[idx] = who;
    const w = winnerOf(state.cells);
    if (w) {
      state.result = w.winner === 'draw' ? 'draw' : w.winner === 1 ? 'p0' : 'p1';
      state.line = w.line;
    } else {
      state.turn = 1 - state.turn;
    }
    syncPieces(true);
    setTurnStatus();
    ctx.push(state, state.turn);
    finishIfNeeded();
    return true;
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result) return;
    if (state.turn !== 1) return;
    busy = true;
    late(() => {
      const idx = botPick(state.cells, ctx.easy);
      busy = false;
      if (idx >= 0) applyMove(idx);
    }, ctx.easy ? 450 : 650);
  }

  const onResize = () => {};
  window.addEventListener('resize', onResize);

  function pickIndex(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const hits = raycaster.intersectObjects(tiles.map((t) => t.tile), false);
    if (hits.length) return hits[0].object.userData.idx;
    return -1;
  }

  function onPointerMove(e) {
    const idx = pickIndex(e.clientX, e.clientY);
    tiles.forEach((t, i) => { t.hover = i === idx; });
    canvas.style.cursor = idx >= 0 && !state.cells[idx] && !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat) ? 'pointer' : 'default';
  }
  function onPointerDown(e) {
    e.preventDefault();
    if (busy || state.result) return;
    const myTurn = ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat;
    if (!myTurn) { ctx.toast('Hozir raqibning navbati.'); return; }
    const idx = pickIndex(e.clientX, e.clientY);
    if (idx < 0 || state.cells[idx]) return;
    applyMove(idx);
    maybeBot();
  }
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);

  // Animatsiya
  gl.onFrame((dt, time) => {
    camera.position.x = Math.sin(time * 0.22) * 0.22;
    camera.position.y = 5.6 + Math.sin(time * 0.31) * 0.08;
    camera.lookAt(0, 0, 0.15);
    for (let i = 0; i < 9; i += 1) {
      const t = tiles[i];
      if (t.anim > 0) {
        t.anim = Math.max(0, t.anim - dt * 5.5);
        const s = 1 - t.anim;
        if (t.piece) {
          const k = 1 + Math.sin(Math.min(1, s) * Math.PI) * 0.18;
          t.piece.scale.setScalar(Math.min(1, s) * k);
          t.piece.position.y = 0.12 + (1 - Math.min(1, s)) * 0.5;
        }
      }
      const active = !state.result && !state.cells[i] && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat);
      const target = t.hover && active ? 0.2 : 0;
      t.glow.material.opacity += (target - t.glow.material.opacity) * Math.min(1, dt * 10);
    }
    if (winLine.visible) winLine.material.opacity = 0.7 + Math.sin(time * 6) * 0.25;
  });

  syncPieces(false);
  setTurnStatus();
  maybeBot();

  return {
    pollMs: 450,
    onRemote(next) {
      if (disposed) return;
      state = JSON.parse(JSON.stringify(next));
      syncPieces(true);
      setTurnStatus();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      gl.dispose();
    },
  };
}
