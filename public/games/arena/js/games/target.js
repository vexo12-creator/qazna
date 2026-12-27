// Nishon 3D — realistik tirdon, o‘qlar, 5 tadan otish, bot va onlayn
import { THREE, setupGL, addLights, canvasTex } from '../gl.js?v=5';

const SHOTS = 5;
const R = 0.85;
const CENTER_Y = 1.45;

function scoreAt(lx, ly) {
  const d = Math.hypot(lx, ly);
  if (d > R) return 0;
  return Math.min(10, Math.max(1, 11 - Math.ceil((d / R) * 10 - 1e-9)));
}

export function init() {
  return { scores: [0, 0], shots: [[], []], turn: 0, result: null };
}

export function mount(ctx, initialState) {
  let state = JSON.parse(JSON.stringify(initialState || init()));
  let disposed = false;
  let busy = false;
  let botTimer = 0;
  let resultTimer = 0;

  const gl = setupGL(ctx.root, { fov: 42, position: [0, CENTER_Y + 0.05, 3.7], target: [0, CENTER_Y, 0], exposure: 1.08, bg: 0x05070a });
  const { scene, camera, canvas } = gl;
  addLights(scene, {
    ambient: 0.34, key: 1.7, keyPos: [3, 5, 5],
    spot: [
      { pos: [0, 4.6, 2.6], intensity: 85, angle: 0.42, penumbra: 0.7, color: 0xfff1d6, target: [0, CENTER_Y, 0], shadow: true },
      { pos: [-3.5, 3.2, -1.2], intensity: 30, angle: 0.6, color: 0x5fa0ff, target: [0, 1.2, 0] },
    ],
    points: [{ color: 0xffb668, intensity: 2.2, pos: [-2.4, 1.2, 1.6] }, { color: 0x6fb6ff, intensity: 2.2, pos: [2.4, 1.2, 1.6] }],
  });

  // pol
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#1a130c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i += 1) {
      g.fillStyle = i % 2 ? '#241a10' : '#1d150d';
      g.fillRect(0, i * (h / 9), w, h / 9);
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 3;
      g.strokeRect(0, i * (h / 9), w, h / 9);
    }
  }, { repeat: [2, 2] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 16), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.08 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -0.5); floor.receiveShadow = true; scene.add(floor);

  // orqa devor va yon devorlar
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.9 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(14, 7, 0.3), wallMat);
  backWall.position.set(0, 3, -2.6); backWall.receiveShadow = true; scene.add(backWall);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.3, 7, 9), wallMat);
    side.position.set(sx * 5.2, 3, 0.2); side.receiveShadow = true; scene.add(side);
  }
  // devordagi nur dog‘i (spotlight glow)
  const glowTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 8, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,236,200,.55)'); gr.addColorStop(0.55, 'rgba(255,210,140,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 5.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.set(0, CENTER_Y + 0.1, -2.43); scene.add(glow);

  // Tirdon
  const standMat = new THREE.MeshPhysicalMaterial({ color: 0x3a2513, roughness: 0.5, metalness: 0.15, clearcoat: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, CENTER_Y, 16), standMat);
  pole.position.set(0, CENTER_Y / 2, -0.16); pole.castShadow = true; scene.add(pole);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.56, 0.08, 28), standMat);
  foot.position.set(0, 0.04, -0.16); foot.castShadow = true; foot.receiveShadow = true; scene.add(foot);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.1), standMat);
  bar.position.set(0, 0.34, -0.16); bar.castShadow = true; scene.add(bar);

  // nishon yuzasi
  const faceTex = canvasTex(1024, 1024, (g, w, h) => {
    const cx = w / 2, cy = h / 2, rad = w / 2 - 6;
    const rings = [
      [1.0, '#f4f1e8', '#d9d4c4'], [0.8, '#15171c', '#2c3039'], [0.6, '#1283c9', '#0b5c93'],
      [0.4, '#d82435', '#9e1524'], [0.2, '#ffcf3d', '#e3a512'],
    ];
    for (const [k, c1, c2] of rings) {
      const gr = g.createRadialGradient(cx - rad * k * 0.35, cy - rad * k * 0.35, rad * k * 0.05, cx, cy, rad * k);
      gr.addColorStop(0, c1); gr.addColorStop(1, c2);
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rad * k, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.stroke();
    }
    // ingichka halqalar va raqamlar
    g.lineWidth = 2;
    for (let i = 1; i <= 10; i += 1) {
      g.strokeStyle = 'rgba(0,0,0,.28)';
      g.beginPath(); g.arc(cx, cy, rad * (i / 10), 0, Math.PI * 2); g.stroke();
    }
    g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 10; i += 1) {
      const rr = rad * ((i - 0.5) / 10);
      const label = String(11 - i);
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        g.fillStyle = i <= 2 || i >= 9 ? 'rgba(20,20,20,.8)' : 'rgba(255,255,255,.85)';
        g.fillText(label, x, y);
      }
    }
  });
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(R, 72),
    new THREE.MeshPhysicalMaterial({ map: faceTex, roughness: 0.55, metalness: 0.02, clearcoat: 0.18, clearcoatRoughness: 0.5 }),
  );
  face.position.set(0, CENTER_Y, 0.001);
  face.receiveShadow = true;
  face.userData.target = true;
  scene.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.025, 0.045, 16, 72), new THREE.MeshPhysicalMaterial({ color: 0x1c1f26, roughness: 0.4, metalness: 0.7 }));
  rim.position.set(0, CENTER_Y, 0); rim.castShadow = true; scene.add(rim);
  const backBoard = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.1, 64), new THREE.MeshStandardMaterial({ color: 0xb9ac8f, roughness: 0.85 }));
  backBoard.rotation.x = Math.PI / 2; backBoard.position.set(0, CENTER_Y, -0.08); backBoard.castShadow = true; scene.add(backBoard);

  // nishonga mo‘ljal olish halqasi
  const reticle = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.062, 32), new THREE.MeshBasicMaterial({ color: 0xff4055, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
  reticle.position.set(0, CENTER_Y, 0.02); reticle.visible = false; reticle.renderOrder = 5; scene.add(reticle);
  const reticle2 = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.095, 32), new THREE.MeshBasicMaterial({ color: 0xff4055, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }));
  reticle2.position.copy(reticle.position); reticle2.visible = false; reticle2.renderOrder = 5; scene.add(reticle2);

  // O‘q (dart) geometriyasi
  const shaftGeo = new THREE.CylinderGeometry(0.011, 0.014, 0.72, 10);
  const tipGeo = new THREE.ConeGeometry(0.028, 0.1, 12);
  const featherGeo = new THREE.PlaneGeometry(0.09, 0.16);
  const shaftMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1c22, roughness: 0.3, metalness: 0.75, clearcoat: 0.4 });
  const tipMat = new THREE.MeshPhysicalMaterial({ color: 0xd8a53c, roughness: 0.2, metalness: 1 });
  const featherMat = new THREE.MeshStandardMaterial({ color: 0xff3b55, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x3a0208, emissiveIntensity: 0.5 });
  function makeArrow() {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(shaftGeo, shaftMat); shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.34; shaft.castShadow = true; g.add(shaft);
    const tip = new THREE.Mesh(tipGeo, tipMat); tip.rotation.x = -Math.PI / 2; tip.position.z = -0.035; g.add(tip);
    for (let k = 0; k < 3; k += 1) {
      const f = new THREE.Mesh(featherGeo, featherMat);
      f.position.z = 0.62;
      f.rotation.z = (k / 3) * Math.PI * 2;
      f.rotation.y = Math.PI / 2;
      f.position.x = Math.cos((k / 3) * Math.PI * 2) * 0.045;
      f.position.y = Math.sin((k / 3) * Math.PI * 2) * 0.045;
      g.add(f);
    }
    return g;
  }

  let arrows = []; // {mesh, anim:{from,to,t,dur}|null}
  let prevCounts = [0, 0];

  function makeFlight(toX, toY, animate) {
    const g = makeArrow();
    const to = new THREE.Vector3(toX + (Math.random() - 0.5) * 0.02, toY + (Math.random() - 0.5) * 0.02, 0.015);
    g.position.copy(to);
    g.rotation.z = (Math.random() - 0.5) * 0.18;
    g.userData = { anim: null };
    scene.add(g);
    if (animate) {
      const from = new THREE.Vector3(0, CENTER_Y - 0.2, 2.7);
      g.position.copy(from);
      g.userData.anim = { from, to, t: 0, dur: 0.24 };
    }
    arrows.push(g);
    return g;
  }

  function projectPopup(x, y, text, color) {
    const v = new THREE.Vector3(x, y, 0.05).project(camera);
    const px = (v.x * 0.5 + 0.5) * (ctx.root.clientWidth || 640);
    const py = (-v.y * 0.5 + 0.5) * (ctx.root.clientHeight || 480);
    const el = document.createElement('div');
    el.className = 'float-txt';
    el.textContent = text;
    el.style.cssText += `position:absolute;left:${px - 20}px;top:${py - 30}px;font-size:26px;color:${color};font-weight:900;pointer-events:none;z-index:8;text-shadow:0 3px 10px rgba(0,0,0,.85);`;
    ctx.root.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function mySeat() { return ctx.mode === 'bot' ? 0 : ctx.seat; }
  function isMyTurn() { return !state.result && (ctx.mode === 'bot' ? state.turn === 0 : state.turn === ctx.seat); }
  function leftFor(seat) { return Math.max(0, SHOTS - state.shots[seat].length); }

  function updateHud() {
    if (!hud) return;
    hud.querySelector('#t-s0').textContent = String(state.scores[0]);
    hud.querySelector('#t-s1').textContent = String(state.scores[1]);
    hud.querySelector('#t-sb0').classList.toggle('active', !state.result && state.turn === 0);
    hud.querySelector('#t-sb1').classList.toggle('active', !state.result && state.turn === 1);
    const dots = (seat) => {
      let s = '';
      for (let i = 0; i < SHOTS; i += 1) {
        const sh = state.shots[seat][i];
        if (!sh) s += '<span style="opacity:.28">●</span>';
        else s += `<span style="color:${sh.score >= 8 ? '#7dffb8' : sh.score >= 5 ? '#ffd66b' : '#ff8a93'}">●</span>`;
      }
      return `<span style="letter-spacing:2px;font-size:10px;">${s}</span>`;
    };
    hud.querySelector('#t-d0').innerHTML = dots(0);
    hud.querySelector('#t-d1').innerHTML = dots(1);
    if (state.result) {
      const winSeat = state.result === 'p0' ? 0 : state.result === 'p1' ? 1 : -1;
      const txt = winSeat === -1 ? '🤝 Durang!' : winSeat === ctx.seat ? '🏆 Siz yutdingiz!' : `😔 ${ctx.mode === 'bot' ? 'Bot' : 'Raqib'} yutdi`;
      hud.querySelector('#t-hint').innerHTML = txt;
      ctx.setStatus(winSeat === -1 ? 'Durang' : winSeat === ctx.seat ? 'Siz yutdingiz!' : 'Mag‘lubiyat', winSeat < 0 ? null : winSeat);
    } else if (isMyTurn()) {
      hud.querySelector('#t-hint').innerHTML = `Nishon markazini bosing · qolgan o‘q: <b>${leftFor(mySeat())}</b> ta`;
      ctx.setStatus('Sizning navbatingiz', state.turn);
    } else {
      hud.querySelector('#t-hint').textContent = ctx.mode === 'bot' ? '🤖 Bot mo‘ljal olmoqda...' : '⏳ Raqib mo‘ljal olmoqda...';
      ctx.setStatus(ctx.mode === 'bot' ? 'Bot o‘ylayapti...' : 'Raqib navbati', state.turn);
    }
  }

  function finishIfNeeded() {
    if (!state.result) return;
    clearTimeout(resultTimer);
    resultTimer = setTimeout(() => {
      if (disposed || !state.result) return;
      if (state.result === 'draw') ctx.finish('draw');
      else ctx.finish(state.result === (ctx.seat === 0 ? 'p0' : 'p1') ? 'win' : 'lose');
    }, 700);
  }

  function shotFrom(seat, lx, ly) {
    const score = scoreAt(lx, ly);
    state.shots[seat].push({ x: +lx.toFixed(3), y: +ly.toFixed(3), score });
    state.scores[seat] += score;
    makeFlight(lx, CENTER_Y + ly, true);
    if (score > 0) projectPopup(lx, CENTER_Y + ly + 0.12, '+' + score, score >= 8 ? '#7dffb8' : '#ffd66b');
    else projectPopup(lx, CENTER_Y + ly + 0.12, 'Miss', '#ff8a93');
    // keyingi navbat / natija
    if (state.shots[0].length >= SHOTS && state.shots[1].length >= SHOTS) {
      state.result = state.scores[0] > state.scores[1] ? 'p0' : state.scores[1] > state.scores[0] ? 'p1' : 'draw';
      state.turn = 0;
    } else {
      state.turn = state.shots[1 - seat].length < SHOTS ? 1 - seat : seat;
    }
    busy = true;
    setTimeout(() => { busy = false; if (!disposed) maybeBot(); }, 420);
    updateHud();
    ctx.push(state, state.turn);
    finishIfNeeded();
    maybeBot();
  }

  function botShot() {
    if (disposed || state.result || state.turn !== 1) return;
    const easy = ctx.easy;
    const maxR = easy ? 0.82 : 0.42;
    const r = Math.pow(Math.random(), easy ? 0.9 : 1.7) * maxR;
    const a = Math.random() * Math.PI * 2;
    shotFrom(1, Math.cos(a) * r, Math.sin(a) * r);
  }

  function maybeBot() {
    if (ctx.mode !== 'bot' || state.result || state.turn !== 1 || busy) return;
    clearTimeout(botTimer);
    botTimer = setTimeout(botShot, ctx.easy ? 750 : 650);
  }

  const raycaster = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  function targetPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ptr, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const pt = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(plane, pt)) return null;
    if (pt.y < 0.05 || pt.y > 3.4 || Math.abs(pt.x) > 2.6) return null;
    return { lx: pt.x, ly: pt.y - CENTER_Y };
  }
  function onMove(e) {
    if (!isMyTurn() || busy) { reticle.visible = false; reticle2.visible = false; canvas.style.cursor = 'default'; return; }
    const p = targetPoint(e.clientX, e.clientY);
    if (!p) { reticle.visible = false; reticle2.visible = false; canvas.style.cursor = 'default'; return; }
    reticle.visible = true; reticle2.visible = true;
    reticle.position.set(p.lx, CENTER_Y + p.ly, 0.02);
    reticle2.position.copy(reticle.position);
    canvas.style.cursor = 'crosshair';
  }
  function onDown(e) {
    e.preventDefault();
    if (state.result || busy) return;
    if (!isMyTurn()) { ctx.toast('Hozir raqibning navbati.'); return; }
    const p = targetPoint(e.clientX, e.clientY);
    if (!p) return;
    shotFrom(mySeat(), p.lx, p.ly);
  }
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerleave', () => { reticle.visible = false; reticle2.visible = false; });

  const hud = document.createElement('div');
  hud.className = 'stage-ui';
  hud.innerHTML = `
    <div class="scorebar">
      <div class="sbox" id="t-sb0"><span class="dot" style="background:#ffc84d"></span><div><div class="nm">${escapeHtml(ctx.names[0] || 'Siz')}</div><div class="sc" id="t-s0">0</div><div id="t-d0"></div></div></div>
      <div class="sbox" id="t-sb1"><span class="dot" style="background:#32c6ff"></span><div><div class="nm">${escapeHtml(ctx.names[1] || 'Raqib')}</div><div class="sc" id="t-s1">0</div><div id="t-d1"></div></div></div>
    </div>
    <div class="hint" id="t-hint"></div>`;
  ctx.root.appendChild(hud);

  function escapeHtml(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  gl.onFrame((dt, time) => {
    camera.position.x = Math.sin(time * 0.23) * 0.08;
    camera.position.y = CENTER_Y + 0.05 + Math.sin(time * 0.3) * 0.025;
    camera.lookAt(0, CENTER_Y, 0);
    for (const a of arrows) {
      const an = a.userData.anim;
      if (an) {
        an.t = Math.min(1, an.t + dt / an.dur);
        const k = an.t;
        a.position.lerpVectors(an.from, an.to, k);
        a.position.z += Math.sin(Math.PI * k) * 0.0;
        if (an.t >= 1) {
          delete a.userData.anim;
          a.position.copy(an.to);
          // yengil tebranish
          a.rotation.x = 0.05;
        }
      }
    }
    if (reticle.visible) {
      const s = 1 + Math.sin(time * 5) * 0.12;
      reticle.scale.setScalar(s);
    }
  });

  // oldingi o‘qlarni chizish
  updateHud();
  maybeBot();

  return {
    pollMs: 500,
    onRemote(next) {
      if (disposed) return;
      const prev0 = state.shots[0].length, prev1 = state.shots[1].length;
      state = JSON.parse(JSON.stringify(next));
      // yangi o‘qlarni animatsiya bilan qo‘shish
      for (let seat = 0; seat < 2; seat += 1) {
        const prev = seat === 0 ? prev0 : prev1;
        for (let i = prev; i < state.shots[seat].length; i += 1) {
          const sh = state.shots[seat][i];
          makeFlight(sh.x, CENTER_Y + sh.y, true);
          if (sh.score > 0) projectPopup(sh.x, CENTER_Y + sh.y + 0.12, '+' + sh.score, sh.score >= 8 ? '#7dffb8' : '#ffd66b');
        }
      }
      busy = false;
      updateHud();
      finishIfNeeded();
    },
    dispose() {
      disposed = true;
      clearTimeout(botTimer);
      clearTimeout(resultTimer);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      hud.remove();
      gl.dispose();
    },
  };
}
