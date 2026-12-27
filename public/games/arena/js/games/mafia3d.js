// Mafia 3D — tungi shahar sahnasi, realistik personajlar, ob-havo va yoritish
import { THREE, setupGL } from '../gl.js';

const SKIN = ['#f2c9a5', '#e2a878', '#c98a5e', '#a26a45', '#6e4630'];
const HAIR = ['#15100c', '#2e1e12', '#4a2f1a', '#7a5a34', '#b8a07a', '#8c8c8c', '#5a1010'];
const SHIRT = ['#1c2534', '#2c3340', '#3a2a22', '#5a1a1e', '#1e3a2c', '#4a3a1e', '#d8d2c4', '#1d1d20', '#3c1f4a', '#233a52'];
const PANTS = ['#14161c', '#1e2430', '#2e2820', '#2a2a2e', '#1a2638'];

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomLook(rnd = Math.random) {
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  return {
    skin: pick(SKIN), hair: pick(HAIR), shirt: pick(SHIRT), pants: pick(PANTS),
    hat: rnd() < 0.34, height: 0.94 + rnd() * 0.12,
  };
}

export function defaultLook() {
  return { skin: SKIN[1], hair: HAIR[1], shirt: SHIRT[0], pants: PANTS[0], hat: false, height: 1 };
}

export const LOOK_PALETTE = { skin: SKIN, hair: HAIR, shirt: SHIRT, pants: PANTS };

export function normalizeLook(look) {
  const base = defaultLook();
  if (!look || typeof look !== 'object') return base;
  return {
    skin: SKIN.includes(look.skin) ? look.skin : base.skin,
    hair: HAIR.includes(look.hair) ? look.hair : base.hair,
    shirt: SHIRT.includes(look.shirt) ? look.shirt : base.shirt,
    pants: PANTS.includes(look.pants) ? look.pants : base.pants,
    hat: !!look.hat,
    height: Math.max(0.9, Math.min(1.08, Number(look.height) || 1)),
  };
}

// ---------- Umumiy geometriyalar (personajlar uchun bir marta yaratiladi) ----------
const G = {
  shoe: new THREE.BoxGeometry(0.115, 0.08, 0.27),
  shin: new THREE.CylinderGeometry(0.052, 0.062, 0.42, 10),
  thigh: new THREE.CylinderGeometry(0.068, 0.078, 0.42, 10),
  pelvis: new THREE.BoxGeometry(0.3, 0.17, 0.2),
  belt: new THREE.BoxGeometry(0.31, 0.055, 0.212),
  torso: new THREE.CylinderGeometry(0.19, 0.152, 0.52, 16),
  shoulder: new THREE.SphereGeometry(0.092, 12, 10),
  armUp: new THREE.CylinderGeometry(0.05, 0.058, 0.3, 10),
  armLow: new THREE.CylinderGeometry(0.042, 0.05, 0.28, 10),
  hand: new THREE.SphereGeometry(0.05, 10, 8),
  neck: new THREE.CylinderGeometry(0.05, 0.056, 0.1, 10),
  skull: new THREE.SphereGeometry(0.115, 20, 16),
  jaw: new THREE.SphereGeometry(0.092, 16, 12),
  nose: new THREE.ConeGeometry(0.021, 0.055, 8),
  eyeW: new THREE.SphereGeometry(0.017, 8, 6),
  eyeP: new THREE.SphereGeometry(0.009, 8, 6),
  brow: new THREE.BoxGeometry(0.042, 0.009, 0.012),
  lip: new THREE.BoxGeometry(0.048, 0.011, 0.014),
  ear: new THREE.SphereGeometry(0.024, 8, 6),
  hairCap: new THREE.SphereGeometry(0.123, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
  hairBack: new THREE.BoxGeometry(0.19, 0.13, 0.07),
  hatBrim: new THREE.CylinderGeometry(0.215, 0.225, 0.022, 20),
  hatCrown: new THREE.CylinderGeometry(0.1, 0.118, 0.13, 18),
  hatBand: new THREE.CylinderGeometry(0.121, 0.121, 0.032, 18),
  lapel: new THREE.BoxGeometry(0.07, 0.3, 0.02),
  shirtV: new THREE.BoxGeometry(0.075, 0.2, 0.014),
  tie: new THREE.BoxGeometry(0.036, 0.23, 0.016),
};

function shade(hex, k) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return c;
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.02, ...opts });
}

/** Realistik tana nisbatlari: bosh, yuz, soch, kostyum, qo‘l va oyoqlar. */
export function makeHuman(rawLook) {
  const look = normalizeLook(rawLook);
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);

  const mSkin = mat(look.skin, { roughness: 0.62 });
  const mSkinD = mat(shade(look.skin, 0.82), { roughness: 0.66 });
  const mHair = mat(look.hair, { roughness: 0.9 });
  const mShirt = mat(look.shirt, { roughness: 0.74 });
  const mShirtD = mat(shade(look.shirt, 0.62), { roughness: 0.7 });
  const mPants = mat(look.pants, { roughness: 0.86 });
  const mShoe = mat('#0c0c0e', { roughness: 0.45 });
  const mBelt = mat('#1a130d', { roughness: 0.5 });
  const mDark = mat('#14110f', { roughness: 0.5 });
  const mWhite = mat('#f2efe9', { roughness: 0.5 });
  const mLip = mat(shade(look.skin, 0.6), { roughness: 0.6 });
  const mTie = mat('#7d1420', { roughness: 0.55 });
  const mHat = mat(look.shirt === '#d8d2c4' ? '#1c1c22' : '#24201c', { roughness: 0.8 });

  const add = (geo, m, x, y, z, parent = body) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Oyoqlar
  const legs = new THREE.Group();
  body.add(legs);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(sx * 0.092, 0.94, 0);
    legs.add(leg);
    add(G.shoe, mShoe, 0, -0.9, 0.035, leg);
    add(G.shin, mPants, 0, -0.66, 0, leg);
    add(G.thigh, mPants, 0, -0.25, 0, leg);
    leg.userData.side = sx;
  }
  // Tana
  add(G.pelvis, mPants, 0, 0.94, 0);
  add(G.belt, mBelt, 0, 1.025, 0);
  const torso = add(G.torso, mShirt, 0, 1.3, 0);
  torso.scale.z = 0.64;
  const chest = add(G.shoulder, mShirt, 0, 1.46, 0);
  chest.scale.set(2.05, 0.72, 1.25);
  // Ko‘ylak yoqasi, galstuk va kostyum lapellari
  add(G.shirtV, mWhite, 0, 1.42, 0.118);
  add(G.tie, mTie, 0, 1.38, 0.129);
  for (const sx of [-1, 1]) {
    const lp = add(G.lapel, mShirtD, sx * 0.068, 1.37, 0.112);
    lp.rotation.z = sx * 0.34;
    lp.rotation.y = sx * -0.25;
  }
  // Qo‘llar
  const arms = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(sx * 0.222, 1.46, 0);
    body.add(arm);
    add(G.shoulder, mShirt, 0, 0, 0, arm);
    const up = add(G.armUp, mShirt, sx * 0.018, -0.17, 0, arm);
    up.rotation.z = sx * 0.06;
    const low = add(G.armLow, mShirt, sx * 0.03, -0.45, 0, arm);
    low.rotation.z = sx * 0.04;
    add(G.hand, mSkin, sx * 0.036, -0.61, 0, arm);
    arms.push(arm);
  }
  // Bo‘yin va bosh
  add(G.neck, mSkin, 0, 1.585, 0);
  const head = new THREE.Group();
  head.position.set(0, 1.71, 0);
  body.add(head);
  const skull = add(G.skull, mSkin, 0, 0, 0, head);
  skull.scale.set(0.92, 1.08, 0.98);
  const jaw = add(G.jaw, mSkin, 0, -0.06, 0.016, head);
  jaw.scale.set(0.95, 0.78, 0.92);
  const nose = add(G.nose, mSkinD, 0, -0.012, 0.112, head);
  nose.rotation.x = Math.PI / 2;
  add(G.lip, mLip, 0, -0.062, 0.098, head);
  for (const sx of [-1, 1]) {
    add(G.eyeW, mWhite, sx * 0.042, 0.018, 0.094, head);
    add(G.eyeP, mDark, sx * 0.042, 0.018, 0.108, head);
    add(G.brow, mHair, sx * 0.042, 0.048, 0.1, head);
    const ear = add(G.ear, mSkin, sx * 0.108, -0.005, 0, head);
    ear.scale.set(0.45, 1, 0.75);
  }
  // Soch
  const hair = add(G.hairCap, mHair, 0, 0.018, -0.006, head);
  hair.scale.set(0.96, 0.92, 1.02);
  const hairBack = add(G.hairBack, mHair, 0, -0.02, -0.07, head);
  hairBack.scale.set(1, 1, 1);
  // Shlyapa (fedora)
  if (look.hat) {
    const hat = new THREE.Group();
    hat.position.set(0, 0.085, 0);
    head.add(hat);
    add(G.hatBrim, mHat, 0, 0, 0.01, hat);
    add(G.hatCrown, mHat, 0, 0.07, 0, hat);
    add(G.hatBand, mBelt, 0, 0.03, 0, hat);
    hair.visible = false;
    hairBack.visible = false;
  }

  body.scale.setScalar(look.height || 1);
  g.userData = { look, body, head, armL: arms[0], armR: arms[1], legs, walk: 0 };
  return g;
}

function facadeTextures(seed) {
  const rnd = mulberry(seed);
  const W = 256; const H = 512;
  const cols = 5; const rows = 9;
  const lit = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) lit.push(rnd() < 0.34);
  }
  const make = (emissive) => {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (emissive) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    else {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const hue = 210 + Math.floor(rnd() * 30);
      g.addColorStop(0, `hsl(${hue},14%,26%)`);
      g.addColorStop(1, `hsl(${hue},16%,15%)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // g‘isht/gips choklari
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
      for (let y = 0; y < H; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }
    const cw = W / cols; const ch = H / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cw + cw * 0.2; const y = r * ch + ch * 0.18;
        const w = cw * 0.6; const h = ch * 0.62;
        const on = lit[r * cols + c];
        if (emissive) {
          if (!on) continue;
          const gr = ctx.createLinearGradient(x, y, x, y + h);
          gr.addColorStop(0, '#ffd98a'); gr.addColorStop(1, '#ff9c3a');
          ctx.fillStyle = gr; ctx.fillRect(x, y, w, h);
        } else {
          ctx.fillStyle = on ? '#ffd27a' : '#0b1220';
          ctx.fillRect(x, y, w, h);
          ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(x + w / 2 - 1, y, 2, h);
          ctx.fillRect(x, y + h / 2 - 1, w, 2);
        }
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: make(false), emissiveMap: make(true) };
}

const PRESETS = {
  waiting: { bg: 0x1a2032, fog: 0x1e2436, fogNear: 22, fogFar: 74, hemi: 0.5, sun: 1.0, sunColor: 0xffd9b0, lamp: 1.0, lit: 0.85, rain: 0.3, exposure: 1.05 },
  day: { bg: 0x7fa6d4, fog: 0x93b3d6, fogNear: 40, fogFar: 120, hemi: 1.05, sun: 2.7, sunColor: 0xfff2df, lamp: 0, lit: 0.04, rain: 0, exposure: 1.0 },
  vote: { bg: 0x4c2f3c, fog: 0x5c3a3e, fogNear: 26, fogFar: 86, hemi: 0.68, sun: 1.5, sunColor: 0xffa25e, lamp: 0.85, lit: 0.7, rain: 0.15, exposure: 1.02 },
  night: { bg: 0x060a16, fog: 0x070c18, fogNear: 14, fogFar: 64, hemi: 0.3, sun: 0.22, sunColor: 0x8fa8ff, lamp: 1.7, lit: 1.0, rain: 0.75, exposure: 1.1 },
  over: { bg: 0x0e1322, fog: 0x101728, fogNear: 20, fogFar: 72, hemi: 0.42, sun: 0.85, sunColor: 0xffd9b0, lamp: 1.1, lit: 0.9, rain: 0.35, exposure: 1.05 },
};

export function createMafiaScene(root) {
  const gl = setupGL(root, {
    fov: 58, far: 150, near: 0.1, position: [0, 8.4, 11.6], shadows: true, exposure: 1.05, bg: 0x1a2032, envIntensity: 0.25,
  });
  const { scene, camera, renderer } = gl;
  if (scene.environment) scene.environmentIntensity = 0.22;
  scene.fog = new THREE.Fog(0x1e2436, 22, 74);

  const hemi = new THREE.HemisphereLight(0xc8d8ff, 0x1a1410, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd9b0, 1.0);
  sun.position.set(-20, 34, 16);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 95;
  sun.shadow.camera.left = -23;
  sun.shadow.camera.right = 23;
  sun.shadow.camera.top = 23;
  sun.shadow.camera.bottom = -23;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  // ---------- Yer: asfalt, yo‘l, maydon ----------
  const noiseCv = document.createElement('canvas');
  noiseCv.width = 256; noiseCv.height = 256;
  {
    const c = noiseCv.getContext('2d');
    c.fillStyle = '#1a1d22'; c.fillRect(0, 0, 256, 256);
    const r = mulberry(7);
    for (let i = 0; i < 5200; i += 1) {
      c.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.12)';
      c.fillRect(r() * 256, r() * 256, 1.6, 1.6);
    }
  }
  const asphaltTex = new THREE.CanvasTexture(noiseCv);
  asphaltTex.wrapS = THREE.RepeatWrapping; asphaltTex.wrapT = THREE.RepeatWrapping;
  asphaltTex.repeat.set(22, 22);
  asphaltTex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 150),
    new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0x9aa0aa, roughness: 0.96, metalness: 0.02 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Yo‘l chiziqlari (ikki ko‘cha kesishmasi)
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xd9c47a, roughness: 0.7, emissive: 0x4a3d14, emissiveIntensity: 0.5 });
  const lineGeo = new THREE.PlaneGeometry(0.16, 1.5);
  const whiteGeo = new THREE.PlaneGeometry(0.5, 2.6);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xcfd4da, roughness: 0.8 });
  for (let d = 15; d < 70; d += 4) {
    for (const s of [-1, 1]) {
      const a = new THREE.Mesh(lineGeo, lineMat);
      a.rotation.x = -Math.PI / 2; a.position.set(0, 0.012, s * d); scene.add(a);
      const b = new THREE.Mesh(lineGeo, lineMat);
      b.rotation.x = -Math.PI / 2; b.rotation.z = Math.PI / 2; b.position.set(s * d, 0.012, 0); scene.add(b);
    }
  }
  for (const s of [-1, 1]) {
    for (const t of [-2.2, -0.8, 0.8, 2.2]) {
      const a = new THREE.Mesh(whiteGeo, whiteMat);
      a.rotation.x = -Math.PI / 2; a.position.set(t, 0.013, s * 14.5); scene.add(a);
      const b = new THREE.Mesh(whiteGeo, whiteMat);
      b.rotation.x = -Math.PI / 2; b.rotation.z = Math.PI / 2; b.position.set(s * 14.5, 0.013, t); scene.add(b);
    }
  }

  // Maydon (tosh yotqizma)
  const cobbleCv = document.createElement('canvas');
  cobbleCv.width = 256; cobbleCv.height = 256;
  {
    const c = cobbleCv.getContext('2d');
    c.fillStyle = '#3a3833'; c.fillRect(0, 0, 256, 256);
    const r = mulberry(21);
    const n = 8; const sz = 256 / n;
    for (let y = 0; y < n; y += 1) {
      for (let x = 0; x < n; x += 1) {
        const off = (y % 2) * sz * 0.5;
        const l = 46 + r() * 22;
        c.fillStyle = `hsl(36,9%,${l}%)`;
        c.fillRect(x * sz + off + 1.5, y * sz + 1.5, sz - 3, sz - 3);
      }
    }
  }
  const cobbleTex = new THREE.CanvasTexture(cobbleCv);
  cobbleTex.wrapS = THREE.RepeatWrapping; cobbleTex.wrapT = THREE.RepeatWrapping;
  cobbleTex.repeat.set(6, 6);
  cobbleTex.colorSpace = THREE.SRGBColorSpace;
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(12.6, 56),
    new THREE.MeshStandardMaterial({ map: cobbleTex, color: 0xb8b0a2, roughness: 0.88 }),
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.02;
  plaza.receiveShadow = true;
  scene.add(plaza);
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(3.6, 4.5, 48),
    new THREE.MeshStandardMaterial({ color: 0x6f6555, roughness: 0.8 }),
  );
  innerRing.rotation.x = -Math.PI / 2; innerRing.position.y = 0.028; scene.add(innerRing);

  // ---------- Binolar ----------
  const litMats = [];
  const rnd = mulberry(1337);
  const bGeoCache = new Map();
  function building(x, z, w, d, h, seed, faceCenter = true) {
    const key = `${w}|${d}|${h}`;
    let geo = bGeoCache.get(key);
    if (!geo) { geo = new THREE.BoxGeometry(w, h, d); bGeoCache.set(key, geo); }
    const tex = facadeTextures(seed);
    const side = new THREE.MeshStandardMaterial({ color: 0x6a7284, roughness: 0.9 });
    const front = new THREE.MeshStandardMaterial({
      map: tex.map, roughness: 0.86, metalness: 0.04,
      emissive: 0xffffff, emissiveMap: tex.emissiveMap, emissiveIntensity: 0.5,
    });
    litMats.push(front);
    const mats = [side, side, side, side, front, front];
    const m = new THREE.Mesh(geo, mats);
    m.position.set(x, h / 2, z);
    if (faceCenter) m.rotation.y = Math.atan2(-x, -z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    // tom va chodir
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.5, d * 1.04), new THREE.MeshStandardMaterial({ color: 0x23262e, roughness: 0.9 }));
    roof.position.set(0, h / 2 + 0.25, 0);
    m.add(roof);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, 0.9, d * 0.22), new THREE.MeshStandardMaterial({ color: 0x3a3f48, roughness: 0.8 }));
    ac.position.set(w * 0.22, h / 2 + 0.9, d * 0.1);
    m.add(ac);
    return m;
  }
  const bldgs = [];
  const ringCount = 20;
  for (let i = 0; i < ringCount; i += 1) {
    const a = (i / ringCount) * Math.PI * 2 + 0.16;
    // ko‘cha yo‘nalishlarini bo‘sh qoldiramiz (0, 90, 180, 270 daraja)
    const deg = ((a * 180) / Math.PI) % 90;
    if (deg < 12 || deg > 78) continue;
    const r = 21 + rnd() * 5;
    const w = 7 + rnd() * 5;
    const d = 7 + rnd() * 4;
    const h = 9 + rnd() * 15;
    bldgs.push(building(Math.cos(a) * r, Math.sin(a) * r, w, d, Math.round(h), 100 + i));
  }
  // Uzoq fondagi minoralar
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + 0.3;
    const r = 44 + rnd() * 12;
    const h = 18 + rnd() * 26;
    building(Math.cos(a) * r, Math.sin(a) * r, 9 + rnd() * 4, 9, Math.round(h), 300 + i);
  }

  // ---------- Ko‘cha chiroqlari ----------
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe6b8, emissive: 0xffd18a, emissiveIntensity: 2.6, roughness: 0.4 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6, metalness: 0.5 });
  const lampLights = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 11.6; const z = Math.sin(a) * 11.6;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.6, 10), poleMat);
    pole.position.set(x, 2.3, z); pole.castShadow = true; scene.add(pole);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.35, 10), poleMat);
    base.position.set(x, 0.18, z); scene.add(base);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), lampMat);
    head.position.set(x, 4.7, z); head.scale.set(1, 1.25, 1); scene.add(head);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.28, 12), poleMat);
    cap.position.set(x, 5.02, z); scene.add(cap);
    if (i % 2 === 0) {
      const pl = new THREE.PointLight(0xffc27a, 0, 26, 2);
      pl.position.set(x, 4.4, z);
      scene.add(pl);
      lampLights.push(pl);
    }
  }

  // ---------- Maydon o‘rtasi: dumaloq stol va stullar ----------
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2214, roughness: 0.62 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.45, metalness: 0.6 });
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.09, 28), new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.45 }));
  tableTop.position.set(0, 0.82, 0); tableTop.castShadow = true; tableTop.receiveShadow = true; scene.add(tableTop);
  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.8, 14), metalMat);
  tableLeg.position.set(0, 0.42, 0); scene.add(tableLeg);
  const tableRim = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.045, 8, 28), woodMat);
  tableRim.rotation.x = Math.PI / 2; tableRim.position.set(0, 0.82, 0); scene.add(tableRim);
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const ch = new THREE.Group();
    ch.position.set(Math.cos(a) * 2.05, 0, Math.sin(a) * 2.05);
    ch.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a)) + Math.PI / 2;
    scene.add(ch);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.5), woodMat); seat.position.y = 0.48; seat.castShadow = true; ch.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.55, 0.07), woodMat); back.position.set(0, 0.8, -0.24); back.castShadow = true; ch.add(back);
    for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 6), metalMat);
      l.position.set(lx, 0.24, lz); ch.add(l);
    }
  }
  // Stol ustidagi chiroq
  const tableLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), lampMat);
  tableLamp.position.set(0, 1.25, 0); scene.add(tableLamp);
  const tableLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.3, 10), metalMat);
  tableLampBase.position.set(0, 1.02, 0); scene.add(tableLampBase);
  const tableLight = new THREE.PointLight(0xffc98a, 0, 15, 2);
  tableLight.position.set(0, 1.9, 0); scene.add(tableLight);

  // ---------- Skameykalar, qutilalar, mashinalar, daraxtlar ----------
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x2d2419, roughness: 0.8 });
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const b = new THREE.Group();
    b.position.set(Math.cos(a) * 9.6, 0, Math.sin(a) * 9.6);
    b.rotation.y = -a + Math.PI / 2;
    scene.add(b);
    const s = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.55), benchMat); s.position.y = 0.47; s.castShadow = true; b.add(s);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.08), benchMat); bk.position.set(0, 0.76, -0.26); bk.castShadow = true; b.add(bk);
    for (const sx of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.47, 0.5), metalMat); leg.position.set(sx, 0.235, 0); b.add(leg);
    }
  }
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x5a4326, roughness: 0.9 });
  for (const [cx, cz, cs, cr] of [[9.2, -6.4, 1.1, 0.3], [8.4, -7.1, 0.9, 0.9], [-9.8, 5.6, 1.0, 0.2], [-8.8, 6.6, 1.2, 0.6], [5.4, 10.2, 0.9, 0.5]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(cs, cs, cs), crateMat);
    c.position.set(cx, cs / 2, cz); c.rotation.y = cr; c.castShadow = true; c.receiveShadow = true; scene.add(c);
  }
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x2b2118, roughness: 0.95 });
  const treeLeafMat = new THREE.MeshStandardMaterial({ color: 0x1c3220, roughness: 0.95 });
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const x = Math.cos(a) * 10.4; const z = Math.sin(a) * 10.4;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 2.2, 8), treeTrunkMat);
    tr.position.set(x, 1.1, z); tr.castShadow = true; scene.add(tr);
    const lf = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), treeLeafMat);
    lf.position.set(x, 2.9, z); lf.scale.set(1, 0.9, 1); lf.castShadow = true; scene.add(lf);
  }
  // Parkdagi mashinalar (qora sedan siluetlari)
  const carBodyMat = new THREE.MeshStandardMaterial({ color: 0x141820, roughness: 0.28, metalness: 0.7 });
  const carGlassMat = new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.15, metalness: 0.4, emissive: 0x334466, emissiveIntensity: 0.08 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.9 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffe0a0, emissiveIntensity: 0.8 });
  function makeCar(x, z, ry, color) {
    const car = new THREE.Group();
    car.position.set(x, 0, z); car.rotation.y = ry; scene.add(car);
    const bm = carBodyMat.clone(); bm.color.setHex(color || 0x141820);
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.62, 4.4), bm); lower.position.y = 0.62; lower.castShadow = true; car.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 2.2), bm); cabin.position.set(0, 1.16, -0.2); cabin.castShadow = true; car.add(cabin);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.38, 2.05), carGlassMat); glass.position.set(0, 1.2, -0.2); car.add(glass);
    for (const [wx, wz] of [[-0.98, 1.4], [0.98, 1.4], [-0.98, -1.4], [0.98, -1.4]]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), wheelMat);
      wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.34, wz); car.add(wh);
    }
    for (const hx of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.06), headMat);
      hl.position.set(hx, 0.72, 2.21); car.add(hl);
    }
    return car;
  }
  makeCar(3.6, 20.5, 0, 0x161a22);
  makeCar(-3.8, -21, Math.PI, 0x2a1414);
  makeCar(21, -3.6, -Math.PI / 2, 0x10202a);
  makeCar(-30, 3.6, Math.PI / 2, 0x1e1c18);

  // ---------- Yomg‘ir ----------
  const RAIN_N = 1500;
  const rainPos = new Float32Array(RAIN_N * 3);
  const rainVel = new Float32Array(RAIN_N);
  const rr = mulberry(99);
  for (let i = 0; i < RAIN_N; i += 1) {
    rainPos[i * 3] = (rr() - 0.5) * 56;
    rainPos[i * 3 + 1] = rr() * 24;
    rainPos[i * 3 + 2] = (rr() - 0.5) * 56;
    rainVel[i] = 15 + rr() * 9;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({ color: 0xa9c1e6, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false });
  const rain = new THREE.Points(rainGeo, rainMat);
  rain.frustumCulled = false;
  scene.add(rain);

  // ---------- Personajlar ----------
  const chars = new Map(); // id -> { group, target:{x,z,ry}, rendered pos }
  const myPos = { x: 0, z: 5.5, ry: Math.PI };

  function setPlayers(players, myId) {
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let c = chars.get(p.id);
      const lookKey = JSON.stringify(p.look || {});
      if (c && c.lookKey !== lookKey) { scene.remove(c.group); c = null; }
      if (!c) {
        const group = makeHuman(p.look);
        group.position.set(Number(p.x) || 0, 0, Number(p.z) || 0);
        group.rotation.y = Number(p.ry) || 0;
        scene.add(group);
        c = { group, lookKey, ax: Number(p.x) || 0, az: Number(p.z) || 0, tx: Number(p.x) || 0, tz: Number(p.z) || 0, try: Number(p.ry) || 0, alive: true, deadSet: false };
        chars.set(p.id, c);
      }
      if (p.id !== myId) {
        // tarmoqdan kelgan maqsad koordinata
        c.tx = Number(p.x) || 0; c.tz = Number(p.z) || 0; c.try = Number(p.ry) || 0;
      }
      const alive = p.alive !== false;
      if (c.alive !== alive) {
        c.alive = alive;
        c.deadSet = false;
      }
    }
    for (const [id, c] of chars) {
      if (!seen.has(id)) { scene.remove(c.group); chars.delete(id); }
    }
  }
  function setLocal(x, z, ry) {
    myPos.x = x; myPos.z = z; myPos.ry = ry;
  }

  // ---------- Yoritish rejimi ----------
  let phase = 'waiting';
  const cur = { bg: new THREE.Color(0x1a2032), fog: new THREE.Color(0x1e2436), sunColor: new THREE.Color(0xffd9b0), fogNear: 22, fogFar: 74, hemi: 0.5, sun: 1, lamp: 1, lit: 0.85, rain: 0.3, exposure: 1.05 };
  function setPhase(p) { phase = PRESETS[p] ? p : 'waiting'; }

  let camTarget = new THREE.Vector3(0, 1, 4);
  let time = 0;

  function frame(dt) {
    time += dt;
    const P = PRESETS[phase];
    const k = Math.min(1, dt * 2.4);
    cur.bg.lerp(new THREE.Color(P.bg), k);
    cur.fog.lerp(new THREE.Color(P.fog), k);
    cur.sunColor.lerp(new THREE.Color(P.sunColor), k);
    cur.fogNear += (P.fogNear - cur.fogNear) * k;
    cur.fogFar += (P.fogFar - cur.fogFar) * k;
    cur.hemi += (P.hemi - cur.hemi) * k;
    cur.sun += (P.sun - cur.sun) * k;
    cur.lamp += (P.lamp - cur.lamp) * k;
    cur.lit += (P.lit - cur.lit) * k;
    cur.rain += (P.rain - cur.rain) * k;
    cur.exposure += (P.exposure - cur.exposure) * k;

    scene.background = cur.bg;
    scene.fog.color.copy(cur.fog);
    scene.fog.near = cur.fogNear;
    scene.fog.far = cur.fogFar;
    hemi.intensity = cur.hemi;
    sun.intensity = cur.sun;
    sun.color.copy(cur.sunColor);
    renderer.toneMappingExposure = cur.exposure;
    for (const l of lampLights) l.intensity = cur.lamp * 34;
    tableLight.intensity = cur.lamp * 16;
    for (const m of litMats) m.emissiveIntensity = cur.lit * 1.5;

    // Yomg‘ir
    rain.visible = cur.rain > 0.04;
    rainMat.opacity = 0.2 + cur.rain * 0.55;
    if (rain.visible) {
      const arr = rainGeo.attributes.position.array;
      const cx = myPos.x; const cz = myPos.z;
      for (let i = 0; i < RAIN_N; i += 1) {
        let y = arr[i * 3 + 1] - rainVel[i] * dt * (0.6 + cur.rain * 0.7);
        if (y < 0) {
          y = 22 + Math.random() * 3;
          arr[i * 3] = cx + (Math.random() - 0.5) * 56;
          arr[i * 3 + 2] = cz + (Math.random() - 0.5) * 56;
        }
        arr[i * 3 + 1] = y;
        // yomg‘ir bulutini o‘yinchi atrofida ushlab turamiz
        if (Math.abs(arr[i * 3] - cx) > 30) arr[i * 3] = cx + (Math.random() - 0.5) * 56;
        if (Math.abs(arr[i * 3 + 2] - cz) > 30) arr[i * 3 + 2] = cz + (Math.random() - 0.5) * 56;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Personajlar interpolatsiyasi va yurish animatsiyasi
    for (const [id, c] of chars) {
      const isMe = id === myPos.id;
      if (isMe) { c.tx = myPos.x; c.tz = myPos.z; c.try = myPos.ry; }
      const dx = c.tx - c.group.position.x;
      const dz = c.tz - c.group.position.z;
      const dist = Math.hypot(dx, dz);
      const moving = dist > 0.02;
      if (moving) {
        const step = Math.min(dist, Math.max(2.4, dist * 7) * dt);
        c.group.position.x += (dx / dist) * step;
        c.group.position.z += (dz / dist) * step;
        // silliq burilish
        let d = c.try - c.group.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        c.group.rotation.y += d * Math.min(1, dt * 9);
      }
      const ud = c.group.userData;
      if (!c.alive) {
        // yiqilgan holat
        c.group.rotation.x = -Math.PI / 2 * 0.94;
        c.group.position.y += (0.2 - c.group.position.y) * Math.min(1, dt * 6);
        continue;
      }
      c.group.rotation.x = 0;
      c.group.position.y += (0 - c.group.position.y) * Math.min(1, dt * 6);
      if (moving) {
        ud.walk += dt * 9;
        const sw = Math.sin(ud.walk) * 0.55;
        ud.armL.rotation.x = sw; ud.armR.rotation.x = -sw;
        if (ud.legs && ud.legs.children.length) {
          ud.legs.children[0].rotation.x = -sw * 0.8;
          ud.legs.children[1].rotation.x = sw * 0.8;
        }
        ud.body.position.y = Math.abs(Math.sin(ud.walk)) * 0.035;
      } else {
        ud.walk += dt * 1.6;
        const idle = Math.sin(ud.walk) * 0.03;
        ud.armL.rotation.x += (idle - ud.armL.rotation.x) * Math.min(1, dt * 6);
        ud.armR.rotation.x += (-idle - ud.armR.rotation.x) * Math.min(1, dt * 6);
        if (ud.legs && ud.legs.children.length) {
          ud.legs.children[0].rotation.x *= 0.85;
          ud.legs.children[1].rotation.x *= 0.85;
        }
        ud.body.position.y *= 0.85;
      }
    }

    // Kamera o‘yinchi orqasidan
    const me = chars.get(myPos.id);
    const fx = me ? me.group.position.x : 0;
    const fz = me ? me.group.position.z : 0;
    camTarget.x += (fx - camTarget.x) * Math.min(1, dt * 4.5);
    camTarget.z += (fz - camTarget.z) * Math.min(1, dt * 4.5);
    camera.position.set(camTarget.x, 8.6, camTarget.z + 11.8);
    camera.lookAt(camTarget.x, 1.15, camTarget.z - 0.6);
    sun.target.position.set(camTarget.x, 0, camTarget.z - 2);
    sun.position.set(camTarget.x - 20, 34, camTarget.z + 14);
  }

  const v3 = new THREE.Vector3();
  function projectPlayer(id) {
    const c = chars.get(id);
    if (!c) return null;
    v3.set(c.group.position.x, c.group.position.y + 2.05 * (c.group.userData.look?.height || 1), c.group.position.z);
    v3.project(camera);
    if (v3.z > 1) return null;
    return { x: (v3.x * 0.5 + 0.5), y: (-v3.y * 0.5 + 0.5) };
  }

  return {
    gl, scene, camera, renderer,
    setPlayers, setLocal, setPhase, frame, projectPlayer,
    setLocalId(id) { myPos.id = id; },
    get myPos() { return myPos; },
    dispose() { gl.dispose(); },
  };
}
