// QAZNA Arena — Three.js yordamchisi (render, muhit, yorug‘lik, teksturalar)
import * as THREE from 'three';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';

export { THREE };

/** Renderer + scena + kamera + muhit xaritasi. Qaytaradi: { renderer, scene, camera, onFrame, dispose } */
export function setupGL(root, { fov = 45, position = [0, 3, 6], target = [0, 0, 0], shadows = true, exposure = 1.08, bg = 0x05070b, near = 0.03, far = 80, envIntensity = 1 } = {}) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;inset:0;overflow:hidden;';
  root.appendChild(wrap);
  const canvas = document.createElement('canvas');
  canvas.className = 'gl-canvas';
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  wrap.appendChild(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  } catch (e) {
    wrap.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#f3cc6c;padding:20px;text-align:center;font-size:14px;">Brauzeringizda 3D grafika (WebGL) yoqilmagan. Boshqa brauzerda oching.</div>';
    throw e;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.Fog(bg, 9, 26);

  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  camera.position.set(...position);
  camera.lookAt(...target);

  let envTex = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
    scene.environment = envTex;
    scene.environmentIntensity = envIntensity;
    pmrem.dispose();
  } catch (e) {
    // muhit xaritasi muhim emas — davom etamiz
  }

  const callbacks = new Set();
  let raf = 0;
  let last = performance.now();
  let disposed = false;

  const resize = () => {
    if (disposed) return;
    const w = Math.max(1, root.clientWidth || wrap.clientWidth || 640);
    const h = Math.max(1, root.clientHeight || wrap.clientHeight || 480);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  let ro = null;
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(resize);
    ro.observe(root);
  }
  window.addEventListener('resize', resize);

  const loop = (t) => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    for (const cb of callbacks) {
      try { cb(dt, t / 1000); } catch (e) { console.error(e); }
    }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(loop);

  return {
    wrap, canvas, renderer, scene, camera,
    onFrame: (cb) => { callbacks.add(cb); return () => callbacks.delete(cb); },
    resize,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', resize);
      callbacks.clear();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            for (const k of Object.keys(m)) {
              const v = m[k];
              if (v && v.isTexture) v.dispose?.();
            }
            m.dispose?.();
          }
        }
      });
      if (envTex) envTex.dispose?.();
      renderer.dispose();
      wrap.remove();
    },
  };
}

/** Canvas tekstura yaratish: draw(ctx, w, h) */
export function canvasTex(w, h, draw, { repeat = null, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

/** Oddiy yog‘och teksturasi */
export function woodTex(base = '#4a2a12', dark = '#1e0f05', light = '#7a4a20') {
  return canvasTex(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, base); g.addColorStop(0.5, dark); g.addColorStop(1, base);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      const y = Math.random() * h;
      ctx.strokeStyle = i % 3 === 0 ? light : dark;
      ctx.globalAlpha = 0.08 + Math.random() * 0.14;
      ctx.lineWidth = 0.6 + Math.random() * 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + Math.random() * 18 - 9, w * 0.7, y + Math.random() * 22 - 11, w, y + Math.random() * 10 - 5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, { repeat: [1, 1] });
}

/** Tekis rangli "mat" tekstura (bilyard suvi, gilam va h.k.) */
export function clothTex(base = '#0d6b4e', dark = '#06402e') {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6000; i += 1) {
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
      ctx.fillRect(Math.random() * w, Math.random() * h, 1.3, 1.3);
    }
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.globalAlpha = 0.35; ctx.fillRect(0, 0, w, h);
  }, { repeat: [4, 4] });
}

/** Yorug‘liklar: yumshoq muhit + asosiy yo‘naltirilgan (soya) + ixtiyoriy nuqtali chiroqlar */
export function addLights(scene, { ambient = 0.45, key = 2.2, keyPos = [3, 7, 4], shadows = true, spot = [], points = [] } = {}) {
  scene.add(new THREE.HemisphereLight(0xdfe9ff, 0x1a1410, ambient));
  const dir = new THREE.DirectionalLight(0xfff3df, key);
  dir.position.set(...keyPos);
  if (shadows) {
    dir.castShadow = true;
    dir.shadow.mapSize.set(1536, 1536);
    dir.shadow.camera.near = 0.5;
    dir.shadow.camera.far = 26;
    dir.shadow.camera.left = -5;
    dir.shadow.camera.right = 5;
    dir.shadow.camera.top = 5;
    dir.shadow.camera.bottom = -5;
    dir.shadow.bias = -0.0006;
    dir.shadow.normalBias = 0.02;
    dir.shadow.radius = 3;
  }
  scene.add(dir);
  for (const s of spot) {
    const l = new THREE.SpotLight(s.color || 0xfff0d8, s.intensity ?? 30, s.distance ?? 14, s.angle ?? 0.55, s.penumbra ?? 0.65, 1.2);
    l.position.set(...s.pos);
    l.target.position.set(...(s.target || [0, 0, 0]));
    scene.add(l, l.target);
    if (s.shadow && shadows) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.bias = -0.0004;
      l.shadow.normalBias = 0.02;
    }
  }
  for (const p of points) {
    const l = new THREE.PointLight(p.color || 0xffe2b0, p.intensity ?? 4, p.distance ?? 8, 2);
    l.position.set(...p.pos);
    scene.add(l);
  }
  return dir;
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function rnd(n = 1) { return Math.random() * n; }
