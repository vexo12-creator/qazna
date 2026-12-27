// Billiard 3D — realistik 8-sharli bilyard: Three.js stol, porloq sharlar, haqiqiy fizika, bot va onlayn
import { THREE, setupGL, addLights, canvasTex, woodTex, clothTex, clamp } from '../gl.js?v=5';

const HALF_L = 1.12;
const HALF_W = 0.56;
const R = 0.0286;
const BX = HALF_L - R;
const BZ = HALF_W - R;
const MAX_SPEED = 2.75;
const FRICTION = 0.36; // m/s^2
const CUSHION_E = 0.76;
const BALL_E = 0.95;
const DT = 1 / 120;

const POCKETS = [
  { x: -HALF_L, z: -HALF_W, r: 0.078 },
  { x: -HALF_L, z: HALF_W, r: 0.078 },
  { x: HALF_L, z: -HALF_W, r: 0.078 },
  { x: HALF_L, z: HALF_W, r: 0.078 },
  { x: 0, z: -HALF_W, r: 0.068 },
  { x: 0, z: HALF_W, r: 0.068 },
];
const BALL_COLORS = {
  0: '#f7f5ef', 1: '#e0ad19', 2: '#1d4ed8', 3: '#c81e1e', 4: '#6d28d9', 5: '#d9621a', 6: '#15803d', 7: '#6d1a1a',
  8: '#111318', 9: '#e0ad19', 10: '#1d4ed8', 11: '#c81e1e', 12: '#6d28d9', 13: '#d9621a', 14: '#15803d', 15: '#6d1a1a',
};
const RACK = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];

function rackBalls() {
  const list = [{ id: 0, x: -0.68, z: 0, pot: false }];
  let idx = 0;
  const apexX = 0.6;
  for (let row = 0; row < 5; row += 1) {
    for (let i = 0; i <= row; i += 1) {
      list.push({ id: RACK[idx], x: apexX + row * (2 * R * 0.866), z: (i - row / 2) * (2 * R * 1.002), pot: false });
      idx += 1;
    }
  }
  return list;
}

export function init() {
  return { balls: rackBalls(), scores: [0, 0], turn: 0, seq: 0, restSeq: 0, shot: null, result: null };
}

function ballTexture(id) {
  const color = BALL_COLORS[id];
  return canvasTex(512, 256, (g, w, h) => {
    if (id === 0) {
      g.fillStyle = '#faf8f2'; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(200,40,40,.85)'; g.beginPath(); g.arc(128, 128, 15, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(384, 128, 15, 0, Math.PI * 2); g.fill();
      return;
    }
    const isStripe = id > 8;
    if (isStripe) { g.fillStyle = '#faf8f2'; g.fillRect(0, 0, w, h); g.fillStyle = color; g.fillRect(0, 66, w, 124); }
    else { g.fillStyle = color; g.fillRect(0, 0, w, h); }
    // yengil porlash/shading
    const sh = g.createLinearGradient(0, 0, 0, h);
    sh.addColorStop(0, 'rgba(255,255,255,.18)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
    for (const cx of [128, 384]) {
      g.beginPath(); g.arc(cx, 128, 40, 0, Math.PI * 2); g.fillStyle = '#faf8f2'; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.stroke();
      g.fillStyle = '#101010'; g.font = 'bold 40px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(id), cx, cx === 128 ? 130 : 130);
    }
  });
}

export function mount(ctx, initialState) {
  const initState = JSON.parse(JSON.stringify(initialState || init()));
  let meta = { scores: initState.scores.slice(), turn: initState.turn || 0, seq: initState.seq || 0, restSeq: initState.restSeq || 0, result: initState.result || null, shot: initState.shot || null };
  let disposed = false;
  let sim = null;
  let busy = false;
  let charging = false;
  let chargeStart = 0;
  let power = 0;
  let aimAngle = 0;
  let pointerHeld = false;
  let botTimer = 0;
  let endTimer = 0;
  const timers = [];
  const late = (fn, ms) => { const t = setTimeout(() => { if (!disposed) fn(); }, ms); timers.push(t); };

  const gl = setupGL(ctx.root, { fov: 44, position: [-1.6, 1.08, 0], target: [0.32, 0, 0], exposure: 1.0, bg: 0x05070a, near: 0.02, far: 40, envIntensity: 0.32 });
  const { scene, camera, canvas } = gl;
  addLights(scene, {
    ambient: 0.3, key: 0, shadows: false,
    points: [
      { color: 0xffd9a6, intensity: 0.32, pos: [-0.72, 1.12, 0], distance: 2.4 },
      { color: 0xffe4bd, intensity: 0.38, pos: [0.05, 1.15, 0], distance: 2.4 },
      { color: 0xffd9a6, intensity: 0.32, pos: [0.8, 1.12, 0], distance: 2.4 },
    ],
  });
  // asosiy soya nuri (stolga tushadigan)
  const key = new THREE.DirectionalLight(0xfff0dc, 0.8);
  key.position.set(-0.4, 2.6, 0.9);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 8;
  key.shadow.camera.left = -1.5; key.shadow.camera.right = 1.5; key.shadow.camera.top = 1.0; key.shadow.camera.bottom = -1.0;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.004; key.shadow.radius = 2.5;
  scene.add(key);
  for (const sx of [-0.72, 0.05, 0.8]) {
    const s = new THREE.SpotLight(0xffe8c8, 3.6, 3.4, 0.62, 0.85, 1.4);
    s.position.set(sx, 1.32, 0); s.target.position.set(sx * 0.6, 0, 0);
    scene.add(s, s.target);
  }

  // ---------- Xona va stol ----------
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: 0x0a0d13, roughness: 0.96, metalness: 0.02 }));
  carpet.rotation.x = -Math.PI / 2; carpet.position.y = -0.86; carpet.receiveShadow = true; scene.add(carpet);

  const woodMap = woodTex('#4a2a12', '#1b0d04', '#7d4c21');
  const woodMat = new THREE.MeshPhysicalMaterial({ map: woodMap, roughness: 0.32, metalness: 0.12, clearcoat: 0.7, clearcoatRoughness: 0.24 });
  const darkWood = new THREE.MeshPhysicalMaterial({ map: woodMap, color: 0x9a8468, roughness: 0.42, metalness: 0.08, clearcoat: 0.5 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 1.48), darkWood);
  body.position.y = -0.19; body.castShadow = true; body.receiveShadow = true; scene.add(body);
  // oltin bezak
  const brassMat = new THREE.MeshPhysicalMaterial({ color: 0xd8a53c, roughness: 0.2, metalness: 1, clearcoat: 0.6 });
  for (const sz of [-1, 1]) {
    const trim = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.025, 0.03), brassMat);
    trim.position.set(0, -0.065, sz * 0.742); scene.add(trim);
  }
  // oyoqlar
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.6, 0.17), darkWood);
    leg.position.set(sx * 1.08, -0.62, sz * 0.52); leg.castShadow = true; scene.add(leg);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 16), brassMat);
    foot.position.set(sx * 1.08, -0.985, sz * 0.52); foot.visible = false; scene.add(foot);
  }

  // suv (bed)
  const cloth = clothTex('#0a5a40', '#032018');
  const bedMat = new THREE.MeshStandardMaterial({ map: cloth, color: 0x9db8aa, roughness: 0.94, metalness: 0.0 });
  const bed = new THREE.Mesh(new THREE.BoxGeometry(HALF_L * 2 + 0.14, 0.05, HALF_W * 2 + 0.14), bedMat);
  bed.position.y = -0.025; bed.receiveShadow = true; scene.add(bed);
  // bosh chiziq (head string) belgisi
  const headLine = new THREE.Mesh(new THREE.PlaneGeometry(0.004, HALF_W * 2), new THREE.MeshBasicMaterial({ color: 0xd8f5e8, transparent: true, opacity: 0.28 }));
  headLine.rotation.x = -Math.PI / 2; headLine.position.set(-HALF_L / 2, 0.002, 0); scene.add(headLine);
  const footSpot = new THREE.Mesh(new THREE.CircleGeometry(0.008, 16), new THREE.MeshBasicMaterial({ color: 0xe9fff6, transparent: true, opacity: 0.4 }));
  footSpot.rotation.x = -Math.PI / 2; footSpot.position.set(0.6, 0.002, 0); scene.add(footSpot);

  // bantlar (cushions)
  const cushionMat = new THREE.MeshPhysicalMaterial({ color: 0x0a5a41, roughness: 0.86, metalness: 0.0, sheen: 0.4, sheenColor: 0x2ad19b });
  const cw = 0.042, ch = 0.042;
  for (const sz of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(HALF_L * 2, ch, cw), cushionMat);
    c.position.set(0, ch / 2, sz * (HALF_W + cw / 2)); c.castShadow = true; c.receiveShadow = true; scene.add(c);
  }
  for (const sx of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(cw, ch, HALF_W * 2), cushionMat);
    c.position.set(sx * (HALF_L + cw / 2), ch / 2, 0); c.castShadow = true; c.receiveShadow = true; scene.add(c);
  }

  // yog‘och tashqi bortlar
  const railW = 0.115, railH = 0.078;
  const rails = [
    { sx: 0, sz: 1, w: HALF_L * 2 + railW * 2 + cw * 2, d: railW },
    { sx: 0, sz: -1, w: HALF_L * 2 + railW * 2 + cw * 2, d: railW },
    { sx: 1, sz: 0, w: railW, d: HALF_W * 2 + cw * 2 },
    { sx: -1, sz: 0, w: railW, d: HALF_W * 2 + cw * 2 },
  ];
  const railTop = new THREE.MeshPhysicalMaterial({ map: woodMap, roughness: 0.26, metalness: 0.14, clearcoat: 0.85, clearcoatRoughness: 0.18 });
  for (const r of rails) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(r.w, railH, r.d), railTop);
    m.position.set(r.sx * (HALF_L + cw + railW / 2), railH / 2 - 0.01, r.sz * (HALF_W + cw + railW / 2));
    m.castShadow = true; m.receiveShadow = true; scene.add(m);
  }
  const railTopY = railH - 0.01;
  // olmos belgilari
  const diamondMat = new THREE.MeshBasicMaterial({ color: 0xf3e6c8 });
  const diamondGeo = new THREE.CircleGeometry(0.009, 4);
  for (let i = 1; i <= 7; i += 1) {
    if (i === 4) continue;
    const x = -HALF_L + (i / 8) * HALF_L * 2;
    for (const sz of [-1, 1]) {
      const d = new THREE.Mesh(diamondGeo, diamondMat);
      d.rotation.x = -Math.PI / 2; d.rotation.z = Math.PI / 4;
      d.position.set(x, railTopY + 0.002, sz * (HALF_W + cw + railW / 2)); scene.add(d);
    }
  }
  for (let i = 1; i <= 3; i += 1) {
    const z = -HALF_W + (i / 4) * HALF_W * 2;
    for (const sx of [-1, 1]) {
      const d = new THREE.Mesh(diamondGeo, diamondMat);
      d.rotation.x = -Math.PI / 2; d.rotation.z = Math.PI / 4;
      d.position.set(sx * (HALF_L + cw + railW / 2), railTopY + 0.002, z); scene.add(d);
    }
  }
  // cho‘ntaklar
  const holeMat = new THREE.MeshBasicMaterial({ color: 0x020204 });
  for (const p of POCKETS) {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(p.r * 0.94, 32), holeMat);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(p.x, railTopY + 0.003, p.z);
    scene.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(p.r, 0.012, 10, 36), new THREE.MeshPhysicalMaterial({ color: 0x2a1a0c, roughness: 0.35, metalness: 0.6, clearcoat: 0.5 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(p.x, railTopY + 0.004, p.z);
    scene.add(rim);
  }

  // osma chiroqlar
  const shadeMat = new THREE.MeshPhysicalMaterial({ color: 0x14302a, roughness: 0.35, metalness: 0.65, clearcoat: 0.5 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff0cf });
  for (const lx of [-0.72, 0.05, 0.8]) {
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.16, 0.12, 28, 1, true), shadeMat);
    shade.position.set(lx, 1.42, 0); scene.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), bulbMat);
    bulb.position.set(lx, 1.36, 0); scene.add(bulb);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.8, 8), shadeMat);
    rod.position.set(lx, 1.86, 0); scene.add(rod);
  }

  // ---------- Sharlar ----------
  const sphereGeo = new THREE.SphereGeometry(R, 36, 24);
  const balls = [];
  const byId = {};
  const materials = {};
  const texCache = {};
  function matFor(id) {
    if (!materials[id]) {
      if (!texCache[id]) texCache[id] = ballTexture(id);
      materials[id] = new THREE.MeshPhysicalMaterial({
        map: texCache[id], roughness: 0.07, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25,
      });
    }
    return materials[id];
  }
  function makeBall(id) {
    const m = new THREE.Mesh(sphereGeo, matFor(id));
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    return m;
  }
  for (const s of initState.balls) {
    const mesh = makeBall(s.id);
    const b = { id: s.id, x: s.x, z: s.z, vx: 0, vz: 0, pot: Boolean(s.pot), mesh, sink: null };
    mesh.position.set(s.x, R, s.z);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    if (b.pot) mesh.visible = false;
    balls.push(b);
    byId[s.id] = b;
  }

  // mo‘ljal chizig‘i, ghost va tayoq
  const aimMat = new THREE.MeshBasicMaterial({ color: 0xfff3d1, transparent: true, opacity: 0.55, depthWrite: false });
  const aimLine = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 1, 8), aimMat);
  aimLine.position.y = R + 0.001; aimLine.visible = false; scene.add(aimLine);
  const ghostRing = new THREE.Mesh(new THREE.RingGeometry(R * 0.86, R * 1.04, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  ghostRing.rotation.x = -Math.PI / 2; ghostRing.position.y = R + 0.002; ghostRing.visible = false; scene.add(ghostRing);

  const stick = new THREE.Group();
  const stickMap = woodTex('#d8b17a', '#8a5a2b', '#f3dcb6');
  const stickMat = new THREE.MeshPhysicalMaterial({ map: stickMap, roughness: 0.25, metalness: 0.08, clearcoat: 0.9, clearcoatRoughness: 0.15 });
  const stickGeo = new THREE.CylinderGeometry(0.0075, 0.0155, 1.36, 14);
  const shaft = new THREE.Mesh(stickGeo, stickMat);
  shaft.rotation.z = -Math.PI / 2;
  shaft.castShadow = true;
  stick.add(shaft);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0078, 0.0078, 0.035, 12), new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.4 }));
  ferrule.rotation.z = -Math.PI / 2; ferrule.position.x = 0.697; stick.add(ferrule);
  const tipM = new THREE.Mesh(new THREE.CylinderGeometry(0.0076, 0.0074, 0.018, 12), new THREE.MeshStandardMaterial({ color: 0x2f6fb5, roughness: 0.7 }));
  tipM.rotation.z = -Math.PI / 2; tipM.position.x = 0.724; stick.add(tipM);
  const butt = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.1, 14), new THREE.MeshPhysicalMaterial({ color: 0x191b22, roughness: 0.3, metalness: 0.5 }));
  butt.rotation.z = -Math.PI / 2; butt.position.x = -0.66; stick.add(butt);
  stick.visible = false;
  scene.add(stick);

  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !meta.result && !sim && !busy && meta.turn === mySeat(); }

  function snapshot() {
    return balls.map((b) => ({ id: b.id, x: +b.x.toFixed(5), z: +b.z.toFixed(5), pot: b.pot }));
  }

  function applySnapshot(snap) {
    for (const s of snap || []) {
      const b = byId[s.id];
      if (!b) continue;
      b.x = s.x; b.z = s.z; b.vx = 0; b.vz = 0;
      b.sink = null;
      if (s.pot) { b.pot = true; b.mesh.visible = false; }
      else {
        b.pot = false; b.mesh.visible = true;
        b.mesh.position.set(s.x, R, s.z); b.mesh.scale.setScalar(1);
      }
    }
  }

  function freeSpotForCue() {
    const xs = [-0.68, -0.6, -0.5, -0.4, -0.76];
    const zs = [0, 0.09, -0.09, 0.18, -0.18, 0.27, -0.27, 0.36, -0.36];
    for (const x of xs) for (const z of zs) {
      let ok = true;
      for (const b of balls) {
        if (b.id === 0 || b.pot) continue;
        if (Math.hypot(b.x - x, b.z - z) < 2 * R + 0.004) { ok = false; break; }
      }
      if (ok) return { x, z };
    }
    return { x: -0.68, z: 0 };
  }
  function respawnCue() {
    const cue = byId[0];
    const p = freeSpotForCue();
    cue.x = p.x; cue.z = p.z; cue.vx = 0; cue.vz = 0; cue.pot = false; cue.sink = null;
    cue.mesh.visible = true; cue.mesh.position.set(p.x, R, p.z); cue.mesh.scale.setScalar(1);
  }

  // ---------- Fizika ----------
  function physicsStep(dt) {
    // ishqalanish va harakat
    for (const b of balls) {
      if (b.pot) continue;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 0) {
        const ns = Math.max(0, sp - FRICTION * dt);
        if (ns < 0.014) { b.vx = 0; b.vz = 0; }
        else { const k = ns / sp; b.vx *= k; b.vz *= k; }
        b.x += b.vx * dt;
        b.z += b.vz * dt;
      }
    }
    // shar-shar to‘qnashuvi
    for (let i = 0; i < balls.length; i += 1) {
      const a = balls[i];
      if (a.pot) continue;
      for (let j = i + 1; j < balls.length; j += 1) {
        const c = balls[j];
        if (c.pot) continue;
        let dx = c.x - a.x, dz = c.z - a.z;
        let dist = Math.hypot(dx, dz);
        if (dist >= 2 * R || dist === 0) continue;
        const nx = dx / dist, nz = dz / dist;
        // ajratish
        const overlap = 2 * R - dist;
        a.x -= nx * overlap * 0.5; a.z -= nz * overlap * 0.5;
        c.x += nx * overlap * 0.5; c.z += nz * overlap * 0.5;
        const rvx = a.vx - c.vx, rvz = a.vz - c.vz;
        const vn = rvx * nx + rvz * nz;
        if (vn <= 0) continue;
        const imp = ((1 + BALL_E) * vn) / 2;
        a.vx -= imp * nx; a.vz -= imp * nz;
        c.vx += imp * nx; c.vz += imp * nz;
      }
    }
    // cho‘ntak va bortlar
    for (const b of balls) {
      if (b.pot) continue;
      let pocketed = false;
      for (const p of POCKETS) {
        if (Math.hypot(b.x - p.x, b.z - p.z) < p.r) {
          b.pot = true; b.vx = 0; b.vz = 0;
          b.sink = { t: 0, dur: 0.24, px: p.x, pz: p.z };
          if (sim) { sim.potted.push(b.id); if (b.id === 0) sim.cuePotted = true; }
          pocketed = true;
          break;
        }
      }
      if (pocketed) continue;
      if (b.x < -BX) { b.x = -BX; if (b.vx < 0) { b.vx = -b.vx * CUSHION_E; b.vz *= 0.985; } }
      else if (b.x > BX) { b.x = BX; if (b.vx > 0) { b.vx = -b.vx * CUSHION_E; b.vz *= 0.985; } }
      if (b.z < -BZ) { b.z = -BZ; if (b.vz < 0) { b.vz = -b.vz * CUSHION_E; b.vx *= 0.985; } }
      else if (b.z > BZ) { b.z = BZ; if (b.vz > 0) { b.vz = -b.vz * CUSHION_E; b.vx *= 0.985; } }
    }
  }

  function allStopped() {
    for (const b of balls) if (!b.pot && (b.vx !== 0 || b.vz !== 0)) return false;
    return true;
  }

  function launchPhysics(shot, local) {
    const cue = byId[0];
    if (cue.pot) respawnCue();
    for (const b of balls) { b.vx = 0; b.vz = 0; }
    const pw = clamp(shot.power, 0.08, 1);
    cue.vx = Math.cos(shot.angle) * pw * MAX_SPEED;
    cue.vz = Math.sin(shot.angle) * pw * MAX_SPEED;
    sim = { shot, potted: [], cuePotted: false, acc: 0, t: 0, local: Boolean(local) };
    meta.seq = Math.max(meta.seq, shot.seq);
  }

  function finalizeSim() {
    if (!sim) return;
    const shot = sim.shot;
    const potted = sim.potted.slice();
    const cuePotted = sim.cuePotted;
    const localSim = sim.local;
    sim = null;
    const seat = shot.seat;
    const objs = potted.filter((id) => id !== 0).length;
    meta.scores[seat] += objs;
    if (cuePotted) respawnCue();
    const remaining = balls.some((b) => b.id !== 0 && !b.pot);
    if (objs > 0 && !cuePotted) meta.turn = seat;
    else meta.turn = 1 - seat;
    if (!remaining) meta.result = meta.scores[0] > meta.scores[1] ? 'p0' : meta.scores[1] > meta.scores[0] ? 'p1' : 'draw';
    meta.restSeq = shot.seq;
    meta.shot = null;
    busy = false; charging = false; power = 0;
    if (objs > 0 && cuePotted) ctx.toast('Foul: oq shar tushdi!');
    else if (cuePotted) ctx.toast('Foul: oq shar tushdi, navbat o‘tdi.');
    updateHud();
    if (localSim) ctx.push({ balls: snapshot(), scores: meta.scores, turn: meta.turn, seq: shot.seq, restSeq: meta.restSeq, shot: null, result: meta.result }, meta.turn);
    if (meta.result) finishIfNeeded();
    maybeBot();
  }

  // ---------- O‘yin holati ----------
  function finishIfNeeded() {
    if (!meta.result) return;
    clearTimeout(endTimer);
    endTimer = setTimeout(() => {
      if (disposed || !meta.result) return;
      if (meta.result === 'draw') ctx.finish('draw');
      else ctx.finish(meta.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
    }, 1400);
  }

  let hud = null;
  function updateHud() {
    if (!hud) return;
    hud.querySelector('#b-s0').textContent = String(meta.scores[0]);
    hud.querySelector('#b-s1').textContent = String(meta.scores[1]);
    hud.querySelector('#b-sb0').classList.toggle('active', !meta.result && meta.turn === 0);
    hud.querySelector('#b-sb1').classList.toggle('active', !meta.result && meta.turn === 1);
    const left = balls.filter((b) => b.id !== 0 && !b.pot).length;
    const hint = hud.querySelector('#b-hint');
    if (meta.result) {
      const winSeat = meta.result === 'p0' ? 0 : meta.result === 'p1' ? 1 : -1;
      hint.innerHTML = winSeat === -1 ? '🤝 Durang!' : winSeat === ctx.seat ? '🏆 Siz yutdingiz!' : `😔 ${ctx.mode === 'bot' ? 'Bot' : 'Raqib'} yutdi`;
      ctx.setStatus(winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : 'Mag‘lubiyat', winSeat < 0 ? null : winSeat);
    } else if (meta.turn === mySeat() && !sim) {
      hint.innerHTML = `<b>Mo‘ljal:</b> sichqonchani yuritib nishonga oling · <b>bosib ushlab turing</b> — kuch oshadi, qo‘yib yuboring — zarba. Qolgan sharlar: ${left}`;
      ctx.setStatus('Sizning navbatingiz', meta.turn);
    } else {
      hint.textContent = ctx.mode === 'bot' ? (sim ? '⏳ Shar harakatlanmoqda...' : '🤖 Bot mo‘ljal olmoqda...') : (sim ? '⏳ Shar harakatlanmoqda...' : '⏳ Raqib navbati...');
      ctx.setStatus(sim ? 'Shar harakatlanmoqda...' : (ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati'), meta.turn);
    }
  }

  function startShot(angle, pw, seat, local) {
    if (sim || busy || meta.result) return;
    const seq = meta.seq + 1;
    const shotParams = { seq, angle, power: pw, seat };
    if (local) {
      const ev = { balls: snapshot(), scores: meta.scores.slice(), turn: meta.turn, seq: meta.restSeq || 0, restSeq: meta.restSeq || 0, shot: shotParams, result: null };
      ctx.push(ev, meta.turn);
    }
    launchPhysics(shotParams, true);
    busy = true; charging = false; power = 0; pointerHeld = false;
    updateHud();
  }

  function botShot() {
    const cue = byId[0];
    const targets = balls.filter((b) => b.id !== 0 && !b.pot);
    if (!targets.length || cue.pot) return { angle: 0, power: 0.5 };
    const clearPath = (x1, z1, x2, z2, exclude, minDist) => {
      const dx = x2 - x1, dz = z2 - z1; const len = Math.hypot(dx, dz);
      if (len < 1e-6) return true;
      for (const b of balls) {
        if (b.pot || exclude.includes(b.id)) continue;
        const t = clamp(((b.x - x1) * dx + (b.z - z1) * dz) / (len * len), 0, 1);
        const px = x1 + dx * t, pz = z1 + dz * t;
        if (Math.hypot(b.x - px, b.z - pz) < minDist) return false;
      }
      return true;
    };
    let best = null;
    for (const b of targets) {
      for (const p of POCKETS) {
        const dxp = p.x - b.x, dzp = p.z - b.z; const dp = Math.hypot(dxp, dzp);
        if (dp < 0.05) continue;
        const ux = dxp / dp, uz = dzp / dp;
        const gx = b.x - ux * 2 * R, gz = b.z - uz * 2 * R;
        const dcx = gx - cue.x, dcz = gz - cue.z; const dc = Math.hypot(dcx, dcz);
        if (dc < 0.06) continue;
        const ax = dcx / dc, az = dcz / dc;
        const dot = ax * ux + az * uz;
        if (dot < 0.22) continue;
        if (!clearPath(cue.x, cue.z, gx, gz, [0, b.id], 2 * R * 0.96)) continue;
        if (!clearPath(b.x, b.z, p.x, p.z, [b.id], 2 * R * 0.9)) continue;
        // ghost nuqtasi sharlar orasida qolmasin
        let overlap = false;
        for (const o of balls) {
          if (o.pot || o.id === 0 || o.id === b.id) continue;
          if (Math.hypot(o.x - gx, o.z - gz) < 2 * R * 0.98) { overlap = true; break; }
        }
        if (overlap) continue;
        const score = dot * 10 - dp * 2.2 - dc * 0.7;
        if (!best || score > best.score) {
          best = { score, angle: Math.atan2(az, ax), power: clamp(0.34 + (dc + dp) * 0.23 + (1 - dot) * 0.18, 0.3, 0.95) };
        }
      }
    }
    if (best) {
      const err = ctx.easy ? 0.085 : 0.032;
      return {
        angle: best.angle + (Math.random() - 0.5) * err,
        power: clamp(best.power * (ctx.easy ? 0.82 + Math.random() * 0.38 : 0.94 + Math.random() * 0.12), 0.25, 1),
      };
    }
    let near = targets[0], nd = Infinity;
    for (const b of targets) { const d = Math.hypot(b.x - cue.x, b.z - cue.z); if (d < nd) { nd = d; near = b; } }
    let a = Math.atan2(near.z - cue.z, near.x - cue.x);
    // to‘g‘ridan-to‘g‘ri zarba berish o‘rniga ozgina burchak
    a += (Math.random() - 0.5) * 0.1;
    return { angle: a, power: 0.45 + Math.random() * 0.3 };
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || meta.result || meta.turn !== 1 || sim || busy) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || meta.result || meta.turn !== 1 || sim || busy) return;
      const s = botShot();
      startShot(s.angle, s.power, 1, true);
    }, ctx.easy ? 1100 : 850);
  }

  // ---------- Mo‘ljal va kiritish ----------
  function pointerToTable(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
    const pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, pt)) return null;
    return pt;
  }
  function aimAtPointer(clientX, clientY) {
    const cue = byId[0];
    const pt = pointerToTable(clientX, clientY);
    if (!pt) return;
    const dx = pt.x - cue.x, dz = pt.z - cue.z;
    if (Math.hypot(dx, dz) < 0.035) return;
    aimAngle = Math.atan2(dz, dx);
  }

  function aimTargetDistance(angle) {
    const cue = byId[0];
    const dx = Math.cos(angle), dz = Math.sin(angle);
    let t = Infinity;
    if (dx > 1e-6) t = Math.min(t, (BX - cue.x) / dx); else if (dx < -1e-6) t = Math.min(t, (-BX - cue.x) / dx);
    if (dz > 1e-6) t = Math.min(t, (BZ - cue.z) / dz); else if (dz < -1e-6) t = Math.min(t, (-BZ - cue.z) / dz);
    for (const b of balls) {
      if (b.id === 0 || b.pot) continue;
      const ox = b.x - cue.x, oz = b.z - cue.z;
      const proj = ox * dx + oz * dz;
      if (proj <= 0) continue;
      const perp2 = ox * ox + oz * oz - proj * proj;
      const r2 = (2 * R) * (2 * R);
      if (perp2 > r2) continue;
      const tt = proj - Math.sqrt(r2 - perp2);
      if (tt > 0 && tt < t) t = tt;
    }
    return Math.max(0, t);
  }

  function updateAimVisuals(dt, time) {
    const cue = byId[0];
    const canAim = isMyTurn() && !cue.pot;
    if (!canAim) {
      aimLine.visible = false; ghostRing.visible = false; stick.visible = false;
      return;
    }
    const dx = Math.cos(aimAngle), dz = Math.sin(aimAngle);
    const dist = aimTargetDistance(aimAngle);
    const len = Math.max(0.001, dist - 0.002);
    aimLine.visible = true;
    aimLine.position.set(cue.x + dx * len / 2, R + 0.001, cue.z + dz * len / 2);
    aimLine.scale.set(1, len, 1);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz));
    aimLine.quaternion.copy(q);
    aimMat.opacity = 0.42 + Math.sin(time * 5) * 0.12;
    ghostRing.visible = dist < 1.2;
    ghostRing.position.set(cue.x + dx * dist, R + 0.002, cue.z + dz * dist);
    ghostRing.material.opacity = 0.6 + Math.sin(time * 6) * 0.25;
    // tayoq
    stick.visible = true;
    if (charging) power = Math.min(1, (performance.now() - chargeStart) / 1100);
    const pull = 0.03 + (charging ? power * 0.2 : 0);
    const back = R + 0.03 + pull + 0.724;
    stick.position.set(cue.x - dx * back, R + 0.006, cue.z - dz * back);
    stick.rotation.y = -aimAngle;
  }

  function onPointerMove(e) {
    if (!isMyTurn()) { canvas.style.cursor = 'default'; return; }
    aimAtPointer(e.clientX, e.clientY);
    canvas.style.cursor = 'crosshair';
  }
  function onPointerDown(e) {
    e.preventDefault();
    if (meta.result) return;
    if (!isMyTurn()) {
      if (!sim) ctx.toast(meta.turn === mySeat() ? 'Hozir shar harakatlanmoqda...' : 'Hozir raqibning navbati.');
      return;
    }
    canvas.setPointerCapture?.(e.pointerId);
    pointerHeld = true;
    aimAtPointer(e.clientX, e.clientY);
    charging = true;
    chargeStart = performance.now();
    power = 0;
    if (powerEl) powerEl.classList.add('show');
  }
  function releaseShot(e) {
    if (e) e.preventDefault?.();
    if (!charging || !isMyTurn()) { charging = false; pointerHeld = false; if (powerEl) powerEl.classList.remove('show'); return; }
    charging = false; pointerHeld = false;
    if (powerEl) powerEl.classList.remove('show');
    const p = 0.16 + Math.max(0, Math.min(1, power)) * 0.84;
    startShot(aimAngle, p, mySeat(), true);
  }
  function onPointerUp(e) {
    if (pointerHeld) { pointerHeld = false; releaseShot(e); }
  }
  function onKeyDown(e) {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!charging && isMyTurn()) { charging = true; chargeStart = performance.now(); power = 0; if (powerEl) powerEl.classList.add('show'); }
    } else if (e.code === 'ArrowLeft') { aimAngle -= 0.03; }
    else if (e.code === 'ArrowRight') { aimAngle += 0.03; }
  }
  function onKeyUp(e) {
    if (e.code === 'Space' && charging) releaseShot();
  }
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // ---------- HUD ----------
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  hud = document.createElement('div');
  hud.className = 'stage-ui';
  hud.innerHTML = `
    <div class="scorebar">
      <div class="sbox" id="b-sb0"><span class="dot" style="background:#ffc84d"></span><div><div class="nm">${esc(ctx.names[0] || 'Siz')}</div><div class="sc" id="b-s0">0</div></div></div>
      <div class="sbox" id="b-sb1"><span class="dot" style="background:#32c6ff"></span><div><div class="nm">${esc(ctx.names[1] || 'Raqib')}</div><div class="sc" id="b-s1">0</div></div></div>
    </div>
    <div class="b-power" id="b-power"><div class="b-power-fill" id="b-power-fill"></div></div>
    <div class="hint" id="b-hint"></div>`;
  ctx.root.appendChild(hud);
  const powerEl = hud.querySelector('#b-power');
  const powerFill = hud.querySelector('#b-power-fill');
  const powerCss = document.createElement('style');
  powerCss.textContent = `
    .b-power { width: min(100%, 440px); height: 12px; border-radius: 999px; background: rgba(8,12,18,.78); border: 1px solid rgba(255,255,255,.14); overflow: hidden; opacity: 0; transition: opacity .15s; }
    .b-power.show { opacity: 1; }
    .b-power-fill { height: 100%; width: 0%; border-radius: 999px; background: linear-gradient(90deg, #3ee08a, #ffd166 55%, #ff5b6e); box-shadow: 0 0 12px rgba(255,200,90,.5); }
    .stage-ui { pointer-events: none; }
  `;
  document.head.appendChild(powerCss);

  // ---------- Kadr tsikli ----------
  let lastPhys = 0;
  gl.onFrame((dt, time) => {
    const nowMs = performance.now();
    let rdt = lastPhys ? Math.min(2.0, Math.max(0.001, (nowMs - lastPhys) / 1000)) : 0.016;
    lastPhys = nowMs;
    // ekran nisbatiga moslash
    const aspect = camera.aspect || 1;
    const vf = (2 * Math.atan(0.58 / Math.max(0.55, aspect)) * 180) / Math.PI;
    const nf = Math.min(72, Math.max(36, vf));
    if (Math.abs(nf - camera.fov) > 0.05) { camera.fov = nf; camera.updateProjectionMatrix(); }
    camera.position.set(-1.6, 1.08 + Math.sin(time * 0.4) * 0.012, Math.sin(time * 0.25) * 0.04);
    camera.lookAt(0.32, 0, 0);

    // fizika
    if (sim) {
      sim.acc += rdt;
      sim.t += rdt;
      let steps = 0;
      const axis = new THREE.Vector3();
      const prevPos = new Map();
      for (const b of balls) if (!b.pot) prevPos.set(b.id, { x: b.x, z: b.z });
      while (sim && sim.acc >= DT && steps < 300) {
        physicsStep(DT);
        sim.acc -= DT;
        steps += 1;
        if (allStopped()) break;
      }
      // aylanayotgan sharlar
      for (const b of balls) {
        if (b.pot) continue;
        const pp = prevPos.get(b.id);
        if (!pp) continue;
        const mvx = b.x - pp.x, mvz = b.z - pp.z;
        const md = Math.hypot(mvx, mvz);
        if (md > 1e-6) {
          axis.set(mvz, 0, -mvx).normalize();
          b.mesh.rotateOnWorldAxis(axis, md / R);
        }
      }
      if (allStopped() || sim.t > 12) finalizeSim();
    }

    // snaryadlarni joylash va cho‘kish animatsiyasi
    for (const b of balls) {
      if (b.pot) {
        if (b.sink) {
          b.sink.t = Math.min(1, b.sink.t + dt / b.sink.dur);
          const k = b.sink.t;
          b.mesh.position.x = b.x + (b.sink.px - b.x) * k;
          b.mesh.position.z = b.z + (b.sink.pz - b.z) * k;
          b.mesh.position.y = R - k * 0.12;
          if (b.sink.t >= 1) { b.mesh.visible = false; b.sink = null; }
        }
        continue;
      }
      b.mesh.position.set(b.x, R, b.z);
    }
    updateAimVisuals(dt, time);
    if (powerEl) {
      if (charging) { powerFill.style.width = `${Math.round(power * 100)}%`; }
    }
  });

  // ---------- Sinxron ----------
  function onRemote(next) {
    if (disposed) return;
    const shot = next.shot;
    if (shot && shot.seq > Math.max(meta.seq, meta.restSeq || 0)) {
      // raqib zarbasi: bir xil fizikani lokal ishga tushiramiz
      applySnapshot(next.balls);
      meta.scores = (next.scores || meta.scores).slice();
      meta.turn = Number(next.turn) || 0;
      meta.restSeq = next.restSeq || meta.restSeq || 0;
      meta.result = null;
      meta.seq = shot.seq - 1;
      launchPhysics(shot, false);
      busy = true;
      updateHud();
    } else if (!shot && (next.restSeq || 0) > (meta.restSeq || 0)) {
      // yakuniy holat to‘g‘ridan-to‘g‘ri keldi
      if (sim) {
        if (sim.shot.seq === next.restSeq) return; // lokal simulyatsiya davom etmoqda
        sim = null;
      }
      meta.restSeq = next.restSeq;
      meta.seq = Math.max(meta.seq, next.seq || 0);
      meta.scores = (next.scores || meta.scores).slice();
      meta.turn = Number(next.turn) || 0;
      meta.result = next.result || null;
      applySnapshot(next.balls);
      busy = false;
      updateHud();
      if (meta.result) finishIfNeeded();
    }
  }

  updateHud();
  maybeBot();

  window.__arenaB = () => ({ sim: sim ? { t: +sim.t.toFixed(2), acc: +sim.acc.toFixed(3), local: sim.local, seq: sim.shot.seq } : null, meta, balls: balls.map((b) => ({ id: b.id, x: +b.x.toFixed(3), z: +b.z.toFixed(3), vx: +b.vx.toFixed(3), vz: +b.vz.toFixed(3), pot: b.pot })) });
  return {
    pollMs: 300,
    onRemote,
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      clearTimeout(endTimer);
      timers.forEach(clearTimeout);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      hud.remove();
      powerCss.remove();
      gl.dispose();
    },
  };
}
