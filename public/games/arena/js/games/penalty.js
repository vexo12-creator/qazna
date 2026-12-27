// Penalti 3D — tungi stadion, darvoza, darvozabon, 5 tadan penalti, bot va onlayn
import { THREE, setupGL, addLights, canvasTex, clamp } from '../gl.js?v=5';

const SHOTS = 5;
const GOAL_HW = 2.4;
const GOAL_H = 2.0;
const BALL_SPOT = new THREE.Vector3(0, 0.22, 3.4);

function computeKick(x, y) {
  const inGoal = Math.abs(x) <= GOAL_HW - 0.06 && y <= GOAL_H - 0.07 && y >= 0.1;
  const zone = x < -0.8 ? -1 : x > 0.8 ? 1 : 0;
  const r = Math.random();
  const dir = r < 0.36 ? -1 : r < 0.72 ? 1 : 0;
  let saved = false;
  if (inGoal && dir === zone) {
    const p = zone === 0 ? 0.82 : (y > 1.45 ? 0.3 : 0.6);
    saved = Math.random() < p;
  }
  return { x: +x.toFixed(3), y: +y.toFixed(3), dir, saved, goal: inGoal && !saved };
}

export function init() {
  return { scores: [0, 0], kicks: [[], []], turn: 0, result: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let busy = false;
  let botTimer = 0;
  let endTimer = 0;
  let releaseTimer = 0;

  const gl = setupGL(ctx.root, { fov: 36, position: [0, 2.15, 8.6], target: [0, 0.95, 1.8], exposure: 1.12, bg: 0x040814, near: 0.05, far: 90 });
  const { scene, camera, canvas } = gl;
  addLights(scene, {
    ambient: 0.38, key: 1.9, keyPos: [4, 9, 6],
    spot: [
      { pos: [-5.5, 8, 4.5], intensity: 160, angle: 0.5, penumbra: 0.7, color: 0xeaf2ff, target: [0, 1, 1.5], shadow: true },
      { pos: [5.5, 8, 4.5], intensity: 160, angle: 0.5, penumbra: 0.7, color: 0xfff1dc, target: [0, 1, 1.5] },
      { pos: [0, 9, 9], intensity: 90, angle: 0.6, penumbra: 0.8, color: 0xffffff, target: [0, 0.5, 3.4] },
    ],
    points: [{ color: 0x7db7ff, intensity: 6, pos: [-7, 5, -4], distance: 22 }, { color: 0xffd9a0, intensity: 6, pos: [7, 5, -4], distance: 22 }],
  });
  scene.fog = new THREE.Fog(0x040814, 16, 48);

  // ---------- Maydon ----------
  const grassTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#15733c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i += 1) { g.fillStyle = '#116634'; g.fillRect(i * (w / 2), 0, w / 2, h); }
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.045)';
      g.fillRect(Math.random() * w, Math.random() * h, 1.4, 2.2);
    }
  }, { repeat: [14, 14] });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.02 }));
  pitch.rotation.x = -Math.PI / 2; pitch.position.set(0, 0, 10); pitch.receiveShadow = true; scene.add(pitch);

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xf2f6ff, roughness: 0.7, emissive: 0x333a44, emissiveIntensity: 0.25 });
  const addLine = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.receiveShadow = true; scene.add(m);
  };
  addLine(10.4, 0.11, 0, 0); // darvoza chizig‘i
  addLine(8.0, 0.1, 0, 2.4); // jarima maydoni oldi
  addLine(0.1, 2.4, -4.0, 1.2); addLine(0.1, 2.4, 4.0, 1.2);
  addLine(4.4, 0.1, 0, 1.05); addLine(0.1, 1.05, -2.2, 0.52); addLine(0.1, 1.05, 2.2, 0.52);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.085, 24), lineMat);
  spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.013, 3.4); scene.add(spot);
  // yoy chizig‘i (yarim aylana)
  const arc = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.06, 40, 1, 0, Math.PI), lineMat);
  arc.rotation.x = -Math.PI / 2; arc.position.set(0, 0.013, 2.4); scene.add(arc);

  // ---------- Stadion ----------
  const crowdTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#070b18'; g.fillRect(0, 0, w, h);
    const cols = ['#d9dff0', '#e7b94d', '#4b8bff', '#ff5b6e', '#48d18c', '#b28cff', '#ff9d4d'];
    // tribunalar pog‘onalari
    for (let row = 0; row < 10; row += 1) {
      g.fillStyle = row % 2 ? 'rgba(20,28,48,.9)' : 'rgba(12,18,34,.9)';
      g.fillRect(0, row * (h / 10), w, h / 10);
      for (let i = 0; i < 220; i += 1) {
        g.fillStyle = cols[Math.floor(Math.random() * cols.length)];
        g.globalAlpha = 0.35 + Math.random() * 0.6;
        const x = Math.random() * w, y = row * (h / 10) + 4 + Math.random() * (h / 10 - 8);
        g.beginPath(); g.arc(x, y, 2.1 + Math.random() * 1.8, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalAlpha = 1;
    const dark = g.createLinearGradient(0, 0, 0, h);
    dark.addColorStop(0, 'rgba(4,8,18,.82)'); dark.addColorStop(0.45, 'rgba(4,8,18,.12)'); dark.addColorStop(1, 'rgba(4,8,18,.55)');
    g.fillStyle = dark; g.fillRect(0, 0, w, h);
  });
  const stands = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 13, 40, 1, true, Math.PI * 0.78, Math.PI * 1.44), new THREE.MeshBasicMaterial({ map: crowdTex, side: THREE.BackSide }));
  stands.position.set(0, 5.5, -2); scene.add(stands);
  // stadion tomi / qorong‘i osmon
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(22.5, 22.5, 2.4, 40, 1, true, Math.PI * 0.75, Math.PI * 1.5), new THREE.MeshStandardMaterial({ color: 0x0a1020, side: THREE.BackSide, roughness: 0.9 }));
  roof.position.set(0, 13, -2); scene.add(roof);

  // projektor minoralari
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1c2333, roughness: 0.5, metalness: 0.7 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const sx of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 12, 10), poleMat);
    tower.position.set(sx * 9.5, 6, -7); scene.add(tower);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 0.25), new THREE.MeshStandardMaterial({ color: 0x0d111a, roughness: 0.4, metalness: 0.6 }));
    panel.position.set(sx * 9.5, 12.2, -7); panel.rotation.x = 0.35; scene.add(panel);
    for (let i = 0; i < 8; i += 1) {
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), lampMat);
      lamp.position.set(sx * 9.5 - 0.9 + (i % 4) * 0.6, 12.25 + Math.floor(i / 4) * 0.45, -6.83);
      lamp.rotation.x = -0.35; scene.add(lamp);
    }
    // yorug‘lik nuri
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(4.2, 15, 24, 1, true), coneMat);
    beam.position.set(sx * 5.6, 6.5, -2.4);
    beam.rotation.z = sx * 0.52; beam.rotation.x = 0.12;
    scene.add(beam);
  }

  // ---------- Darvoza ----------
  const postMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f5fb, roughness: 0.22, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 });
  const postGeo = new THREE.CylinderGeometry(0.065, 0.065, GOAL_H, 18);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(sx * GOAL_HW, GOAL_H / 2, 0); post.castShadow = true; scene.add(post);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, GOAL_H, 12), postMat);
    back.position.set(sx * GOAL_HW, GOAL_H / 2, -0.95); back.castShadow = true; scene.add(back);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 12), postMat);
    topBar.rotation.x = Math.PI / 2; topBar.position.set(sx * GOAL_HW, GOAL_H, -0.475); scene.add(topBar);
  }
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, GOAL_HW * 2 + 0.13, 18), postMat);
  crossbar.rotation.z = Math.PI / 2; crossbar.position.set(0, GOAL_H, 0); crossbar.castShadow = true; scene.add(crossbar);

  // to‘r
  const netTex = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.72)'; g.lineWidth = 1.1;
    for (let i = 0; i <= 16; i += 1) {
      g.beginPath(); g.moveTo(i * (w / 16), 0); g.lineTo(i * (w / 16), h); g.stroke();
      g.beginPath(); g.moveTo(0, i * (h / 16)); g.lineTo(w, i * (h / 16)); g.stroke();
    }
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HW * 2, GOAL_H), netMat);
  backNet.position.set(0, GOAL_H / 2, -0.95); scene.add(backNet);
  const sideNetGeo = new THREE.PlaneGeometry(0.95, GOAL_H);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(sideNetGeo, netMat);
    side.rotation.y = Math.PI / 2; side.position.set(sx * GOAL_HW, GOAL_H / 2, -0.475); scene.add(side);
  }
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HW * 2, 0.95), netMat);
  topNet.rotation.x = Math.PI / 2; topNet.position.set(0, GOAL_H, -0.475); scene.add(topNet);

  // ---------- Darvozabon ----------
  const keeper = new THREE.Group();
  const kitMat = new THREE.MeshPhysicalMaterial({ color: 0xd7ff3d, roughness: 0.55, metalness: 0.05, emissive: 0x354400, emissiveIntensity: 0.35 });
  const kitDark = new THREE.MeshStandardMaterial({ color: 0x161b24, roughness: 0.7 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a37a, roughness: 0.65 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xff7a2f, roughness: 0.5, emissive: 0x4a1c00, emissiveIntensity: 0.35 });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.3), kitMat); torso.position.y = 1.02; torso.castShadow = true; keeper.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), skinMat); head.position.y = 1.55; head.castShadow = true; keeper.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x1c130c, roughness: 0.8 })); hair.position.y = 1.57; keeper.add(hair);
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.3), kitDark); shorts.position.y = 0.52; keeper.add(shorts);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.52, 0.22), kitDark);
    leg.position.set(sx * 0.16, 0.26, 0); leg.castShadow = true; keeper.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.36), new THREE.MeshStandardMaterial({ color: 0x0c0f14, roughness: 0.4 }));
    boot.position.set(sx * 0.16, 0.06, 0.06); keeper.add(boot);
  }
  const armL = new THREE.Group(), armR = new THREE.Group();
  for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.6, 0.17), kitMat); sleeve.position.y = -0.28; sleeve.castShadow = true; arm.add(sleeve);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), gloveMat); glove.position.y = -0.62; glove.castShadow = true; arm.add(glove);
    arm.position.set(sx * 0.38, 1.33, 0.02);
    arm.rotation.z = sx * 0.28;
    keeper.add(arm);
  }
  keeper.position.set(0, 0, 0.3);
  scene.add(keeper);
  // darvozabon soyasi
  const kShadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  kShadow.rotation.x = -Math.PI / 2; kShadow.position.set(0, 0.015, 0.3); scene.add(kShadow);

  // ---------- To‘p ----------
  const ballTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#f4f4f2'; g.fillRect(0, 0, w, h);
    const pent = (cx, cy, r, rot) => {
      g.beginPath();
      for (let i = 0; i < 5; i += 1) {
        const a = rot + (i / 5) * Math.PI * 2;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fillStyle = '#15171c'; g.fill();
    };
    for (let i = 0; i < 5; i += 1) {
      const cx = (i + 0.5) * (w / 5);
      pent(cx, h * 0.5, 26, -Math.PI / 2 + (i % 2 ? 0.3 : 0));
      pent(cx, h * 0.08, 22, Math.PI / 2);
      pent(cx, h * 0.92, 22, Math.PI / 2);
    }
    for (let i = 0; i < 4; i += 1) {
      const cx = (i + 1) * (w / 4.0);
      pent(cx, h * 0.29, 22, 0);
      pent(cx, h * 0.71, 22, 0);
    }
    // chok chiziqlari
    g.strokeStyle = 'rgba(20,22,28,.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 5; i += 1) {
      const cx = (i + 0.5) * (w / 5);
      g.beginPath(); g.moveTo(cx, h * 0.18); g.lineTo(cx + 40, h * 0.5); g.lineTo(cx, h * 0.82); g.stroke();
    }
  });
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 44, 32),
    new THREE.MeshPhysicalMaterial({ map: ballTex, roughness: 0.3, metalness: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.18 }),
  );
  ball.position.copy(BALL_SPOT); ball.castShadow = true; ball.receiveShadow = true; scene.add(ball);

  // mo‘ljal halqasi
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.075, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthTest: false }));
  reticle.position.set(0, 1.0, 0.03); reticle.visible = false; reticle.renderOrder = 6; scene.add(reticle);
  const reticle2 = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.18, 32), new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthTest: false }));
  reticle2.position.copy(reticle.position); reticle2.visible = false; reticle2.renderOrder = 6; scene.add(reticle2);

  // ---------- Animatsiya holatlari ----------
  let ballAnim = null; // {rec, t, dur, phase, from, to}
  let keeperAnim = null; // {t, dur, dir}
  let prevKicks = [state.kicks[0].length, state.kicks[1].length];

  function resetActors() {
    ballAnim = null; keeperAnim = null;
    ball.visible = true; ball.position.copy(BALL_SPOT); ball.rotation.set(0.3, 0, 0);
    keeper.position.set(0, 0, 0.3); keeper.rotation.set(0, 0, 0);
    armL.rotation.z = -0.28; armR.rotation.z = 0.28;
    kShadow.position.set(0, 0.015, 0.3); kShadow.scale.setScalar(1);
    keeper.visible = true;
  }

  function popup(x, y, text, color) {
    const v = new THREE.Vector3(x, y, 0.05).project(camera);
    const px = (v.x * 0.5 + 0.5) * (ctx.root.clientWidth || 640);
    const py = (-v.y * 0.5 + 0.5) * (ctx.root.clientHeight || 480);
    const el = document.createElement('div');
    el.className = 'float-txt';
    el.textContent = text;
    el.style.cssText += `position:absolute;left:${px - 46}px;top:${py - 24}px;width:92px;text-align:center;font-size:22px;font-weight:900;color:${color};pointer-events:none;z-index:8;text-shadow:0 3px 12px rgba(0,0,0,.9);`;
    ctx.root.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  function startKickAnim(rec) {
    resetActors();
    busy = true;
    clearTimeout(releaseTimer);
    ballAnim = {
      rec, t: 0, dur: 0.56, phase: 'fly',
      from: BALL_SPOT.clone(),
      to: new THREE.Vector3(rec.x, rec.y, rec.goal ? -0.78 : rec.saved ? 0.35 : -1.1),
    };
    keeperAnim = { t: 0, dur: 0.34, dir: rec.dir };
  }

  function animateActors(dt) {
    if (ballAnim) {
      const a = ballAnim;
      a.t = Math.min(1, a.t + dt / a.dur);
      const k = a.t;
      if (a.phase === 'fly') {
        ball.position.lerpVectors(a.from, a.to, k);
        // parabola yoyi
        const baseY = a.from.y + (a.to.y - a.from.y) * k;
        ball.position.y = Math.max(0.11, baseY + Math.sin(Math.PI * k) * 0.32);
        ball.rotation.x -= dt * 22; ball.rotation.z += dt * 7;
        if (a.t >= 1) {
          if (a.rec.saved) {
            popup(a.rec.x, a.rec.y + 0.35, 'SAQLADI! 🧤', '#ffd166');
            a.phase = 'bounce'; a.t = 0; a.dur = 0.42;
            a.from = ball.position.clone();
            a.to = new THREE.Vector3(a.rec.x * 0.55 + a.rec.dir * 0.4, 0.22, 2.3);
          } else if (a.rec.goal) {
            popup(a.rec.x, a.rec.y + 0.35, 'GOAL! ⚽', '#7dffb8');
            a.phase = 'rest'; a.t = 0; a.dur = 0.3;
          } else {
            popup(a.rec.x, a.rec.y + 0.35, 'MISS!', '#ff8a93');
            a.phase = 'rest'; a.t = 0; a.dur = 0.3;
          }
        }
      } else if (a.phase === 'bounce') {
        ball.position.lerpVectors(a.from, a.to, k);
        ball.position.y = Math.max(0.22, a.from.y + (a.to.y - a.from.y) * k + Math.sin(Math.PI * k) * 0.25);
        if (a.t >= 1) { a.phase = 'rest'; a.t = 0; a.dur = 0.35; }
      } else {
        if (a.t >= 1) {
          if (a.rec.goal) ball.visible = false;
          ballAnim = null;
        }
      }
    }
    if (keeperAnim) {
      const a = keeperAnim;
      a.t = Math.min(1, a.t + dt / a.dur);
      const k = a.t * a.t * (3 - 2 * a.t);
      keeper.position.x = a.dir * 1.35 * k;
      keeper.position.y = a.dir !== 0 ? Math.abs(Math.sin(Math.PI * k)) * 0.18 : 0;
      keeper.rotation.z = -a.dir * 0.55 * k;
      armL.rotation.z = -0.28 - (a.dir === -1 ? 2.3 : a.dir === 1 ? 0.8 : 1.4) * k;
      armR.rotation.z = 0.28 + (a.dir === 1 ? 2.3 : a.dir === -1 ? 0.8 : 1.4) * k;
      kShadow.position.x = a.dir * 1.35 * k;
      kShadow.scale.setScalar(1 + k * 0.4);
      if (a.t >= 1) keeperAnim = null;
    }
  }

  // ---------- O‘yin mantiqi ----------
  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat); }

  function updateHud() {
    if (!hud) return;
    hud.querySelector('#p-s0').textContent = String(state.scores[0]);
    hud.querySelector('#p-s1').textContent = String(state.scores[1]);
    hud.querySelector('#p-sb0').classList.toggle('active', !state.result && state.turn === 0);
    hud.querySelector('#p-sb1').classList.toggle('active', !state.result && state.turn === 1);
    const dots = (seat) => {
      let s = '';
      for (let i = 0; i < SHOTS; i += 1) {
        const k = state.kicks[seat][i];
        if (!k) s += '<span style="opacity:.28">●</span>';
        else s += `<span style="color:${k.goal ? '#7dffb8' : '#ff8a93'}">●</span>`;
      }
      return `<span style="letter-spacing:2px;font-size:10px;">${s}</span>`;
    };
    hud.querySelector('#p-d0').innerHTML = dots(0);
    hud.querySelector('#p-d1').innerHTML = dots(1);
    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : state.result === 'p1' ? 1 : -1;
      hud.querySelector('#p-hint').innerHTML = winSeat === -1 ? '🤝 Durang!' : winSeat === ctx.seat ? '🏆 Siz yutdingiz!' : `😔 ${ctx.mode === 'bot' ? 'Bot' : 'Raqib'} yutdi`;
      ctx.setStatus(winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : 'Mag‘lubiyat', winSeat < 0 ? null : winSeat);
    } else if (isMyTurn()) {
      const n = state.kicks[mySeat()].length + 1;
      hud.querySelector('#p-hint').innerHTML = `Darvozadagi nuqtani bosing — <b>${n}-penalti</b>`;
      ctx.setStatus('Sizning zarbangiz', state.turn);
    } else {
      hud.querySelector('#p-hint').textContent = ctx.mode === 'bot' ? '🤖 Bot to‘pni mo‘ljallamoqda...' : '⏳ Raqib zarbasi...';
      ctx.setStatus(ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati', state.turn);
    }
  }

  function finishIfNeeded() {
    if (!state.result) return;
    clearTimeout(endTimer);
    endTimer = setTimeout(() => {
      if (disposed || !state.result) return;
      if (state.result === 'draw') ctx.finish('draw');
      else ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
    }, 1500);
  }

  function afterKick() {
    updateHud();
    ctx.push(state, state.turn);
    finishIfNeeded();
  }

  function takeKick(seat, x, y) {
    if (state.result || busy) return;
    if (seat !== state.turn) return;
    const rec = computeKick(clamp(x, -2.9, 2.9), clamp(y, 0.06, 2.3));
    state.kicks[seat].push(rec);
    if (rec.goal) state.scores[seat] += 1;
    if (state.kicks[0].length >= SHOTS && state.kicks[1].length >= SHOTS) {
      state.result = state.scores[0] > state.scores[1] ? 'p0' : state.scores[1] > state.scores[0] ? 'p1' : 'draw';
      state.turn = 0;
    } else {
      const other = 1 - seat;
      state.turn = state.kicks[other].length < SHOTS ? other : seat;
    }
    startKickAnim(rec);
    afterKick();
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => {
      if (disposed) return;
      busy = false;
      if (!state.result) resetActors();
      maybeBot();
    }, 1350);
  }

  function botAim() {
    const easy = ctx.easy;
    const side = Math.random() < 0.5 ? -1 : 1;
    let x, y;
    if (easy) {
      x = (Math.random() * 2 - 1) * 2.15; y = 0.25 + Math.random() * 1.55;
      if (Math.random() < 0.18) x = side * 2.7;
    } else {
      const corner = Math.random() < 0.72;
      x = corner ? side * (1.15 + Math.random() * 0.95) : (Math.random() * 2 - 1) * 0.9;
      y = corner ? 0.35 + Math.random() * 1.35 : 0.4 + Math.random() * 0.8;
    }
    return [x, y];
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1 || busy) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(() => {
      if (disposed || state.result || state.turn !== 1 || busy) return;
      const [x, y] = botAim();
      takeKick(1, x, y);
    }, ctx.easy ? 900 : 750);
  }

  // ---------- Kiritish ----------
  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  function goalPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.03);
    const pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, pt)) return null;
    if (Math.abs(pt.x) > 3.4 || pt.y < -0.2 || pt.y > 3.0) return null;
    return { x: pt.x, y: pt.y };
  }
  function onMove(e) {
    if (!isMyTurn() || busy) { reticle.visible = false; reticle2.visible = false; canvas.style.cursor = 'default'; return; }
    const p = goalPoint(e.clientX, e.clientY);
    if (!p) { reticle.visible = false; reticle2.visible = false; canvas.style.cursor = 'default'; return; }
    reticle.visible = true; reticle2.visible = true;
    reticle.position.set(p.x, p.y, 0.03); reticle2.position.copy(reticle.position);
    canvas.style.cursor = 'crosshair';
  }
  function onDown(e) {
    e.preventDefault();
    if (state.result || busy) return;
    if (!isMyTurn()) { ctx.toast('Hozir raqibning zarbasi.'); return; }
    const p = goalPoint(e.clientX, e.clientY);
    if (!p) return;
    reticle.visible = false; reticle2.visible = false;
    takeKick(mySeat(), p.x, p.y);
  }
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerleave', () => { reticle.visible = false; reticle2.visible = false; });

  const hud = document.createElement('div');
  hud.className = 'stage-ui';
  hud.innerHTML = `
    <div class="scorebar">
      <div class="sbox" id="p-sb0"><span class="dot" style="background:#ffc84d"></span><div><div class="nm">${escapeHtml(ctx.names[0] || 'Siz')}</div><div class="sc" id="p-s0">0</div><div id="p-d0"></div></div></div>
      <div class="sbox" id="p-sb1"><span class="dot" style="background:#32c6ff"></span><div><div class="nm">${escapeHtml(ctx.names[1] || 'Raqib')}</div><div class="sc" id="p-s1">0</div><div id="p-d1"></div></div></div>
    </div>
    <div class="hint" id="p-hint"></div>`;
  ctx.root.appendChild(hud);

  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- Kadr tsikli ----------
  gl.onFrame((dt, time) => {
    // Ekran nisbatiga moslash: darvoza har qanday ekranda to‘liq ko‘rinadi
    const aspect = camera.aspect || 1;
    const vf = (2 * Math.atan(0.43 / Math.max(0.42, aspect)) * 180) / Math.PI;
    const newFov = Math.min(82, Math.max(22, vf));
    if (Math.abs(newFov - camera.fov) > 0.05) { camera.fov = newFov; camera.updateProjectionMatrix(); }
    camera.position.x = Math.sin(time * 0.2) * 0.1;
    camera.lookAt(0, 0.98, 1.9);

    animateActors(dt);
    if (reticle.visible) reticle.scale.setScalar(1 + Math.sin(time * 5) * 0.14);
    if (!ballAnim && !busy) { ball.position.y = BALL_SPOT.y + Math.sin(time * 2.4) * 0.004; }
  });

  resetActors();
  updateHud();
  maybeBot();

  return {
    pollMs: 400,
    onRemote(next) {
      if (disposed) return;
      const prev0 = state.kicks[0].length, prev1 = state.kicks[1].length;
      state = JSON.parse(JSON.stringify(next));
      let newKick = null;
      for (let seat = 0; seat < 2; seat += 1) {
        const prev = seat === 0 ? prev0 : prev1;
        if (state.kicks[seat].length > prev) newKick = { rec: state.kicks[seat][state.kicks[seat].length - 1], seat };
      }
      if (newKick) {
        startKickAnim(newKick.rec);
        clearTimeout(releaseTimer);
        releaseTimer = setTimeout(() => {
          if (disposed) return;
          busy = false;
          if (!state.result) resetActors();
        }, 1350);
      }
      updateHud();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      clearTimeout(endTimer);
      clearTimeout(releaseTimer);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      hud.remove();
      gl.dispose();
    },
  };
}
