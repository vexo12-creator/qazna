import { useEffect, useRef } from 'react';
import { fitCanvas, hasItem, roundRect, type GameProps } from './shared';

// Poyga: 3D perspektival yo‘l, egri burilishlar, tepaliklar, boshqa mashinalar.
const SEG_LEN = 200;
const ROAD_W = 2200;
const DRAW = 90;
const CAM_H = 1100;
const CAM_DEPTH = 1 / Math.tan((100 / 2) * Math.PI / 180);
const MAX_SPEED = 13000;

const hillY = (z: number) => Math.sin(z * 0.00004) * 650 + Math.cos(z * 0.000013) * 900;
const curveAt = (i: number) => ROAD_W * 0.03 * (Math.sin(i * 0.013) + 0.6 * Math.sin(i * 0.0053 + 1.3));

const CAR_COLORS = ['#c0392b', '#2e86de', '#27ae60', '#8e44ad', '#d35400', '#bdc3c7', '#16a085', '#e67e22'];

interface TrafficCar {
  z: number;
  offset: number;
  speed: number;
  color: string;
}

function drawTrafficCar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottom: number,
  cw: number,
  color: string,
) {
  const ch = cw * 0.62;
  const top = bottom - ch;
  ctx.save();
  // soya
  ctx.fillStyle = 'rgba(0,0,0,.35)';
  ctx.beginPath();
  ctx.ellipse(cx, bottom, cw * 0.54, ch * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  // g‘ildiraklar
  ctx.fillStyle = '#111';
  ctx.fillRect(cx - cw * 0.46, bottom - ch * 0.34, cw * 0.16, ch * 0.34);
  ctx.fillRect(cx + cw * 0.3, bottom - ch * 0.34, cw * 0.16, ch * 0.34);
  // korpus
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, color);
  g.addColorStop(1, '#111');
  ctx.fillStyle = g;
  roundRect(ctx, cx - cw / 2, top + ch * 0.28, cw, ch * 0.58, cw * 0.1);
  ctx.fill();
  // tom
  ctx.fillStyle = color;
  roundRect(ctx, cx - cw * 0.36, top, cw * 0.72, ch * 0.42, cw * 0.09);
  ctx.fill();
  // orqa oyna
  ctx.fillStyle = 'rgba(15,25,40,.9)';
  roundRect(ctx, cx - cw * 0.28, top + ch * 0.05, cw * 0.56, ch * 0.24, cw * 0.05);
  ctx.fill();
  // chiroqlar
  ctx.fillStyle = '#ff3b30';
  ctx.shadowColor = '#ff3b30';
  ctx.shadowBlur = Math.max(4, cw * 0.08);
  ctx.fillRect(cx - cw * 0.44, top + ch * 0.48, cw * 0.2, ch * 0.1);
  ctx.fillRect(cx + cw * 0.24, top + ch * 0.48, cw * 0.2, ch * 0.1);
  ctx.restore();
}

function drawPlayerCar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottom: number,
  cw: number,
  tilt: number,
  gold: boolean,
  invuln: boolean,
) {
  const ch = cw * 0.58;
  const top = bottom - ch;
  ctx.save();
  ctx.translate(cx, bottom);
  ctx.rotate(tilt);
  if (invuln) {
    ctx.shadowColor = '#4fc3f7';
    ctx.shadowBlur = 28;
  }
  // soya
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.ellipse(0, 0, cw * 0.56, ch * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // g‘ildiraklar
  ctx.fillStyle = '#0b0b0b';
  ctx.fillRect(-cw * 0.48, -ch * 0.34, cw * 0.16, ch * 0.34);
  ctx.fillRect(cw * 0.32, -ch * 0.34, cw * 0.16, ch * 0.34);
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(-cw * 0.46, -ch * 0.3, cw * 0.12, ch * 0.08);
  ctx.fillRect(cw * 0.34, -ch * 0.3, cw * 0.12, ch * 0.08);
  // korpus
  const body = ctx.createLinearGradient(0, top, 0, 0);
  if (gold) {
    body.addColorStop(0, '#ffe27a');
    body.addColorStop(0.45, '#e7b94d');
    body.addColorStop(1, '#6e4d0d');
  } else {
    body.addColorStop(0, '#ff5b4a');
    body.addColorStop(0.45, '#b3201c');
    body.addColorStop(1, '#3a0908');
  }
  ctx.fillStyle = body;
  roundRect(ctx, -cw / 2, -ch * 0.72, cw, ch * 0.66, cw * 0.09);
  ctx.fill();
  // tom
  ctx.fillStyle = gold ? '#f3cc6c' : '#d63a30';
  ctx.beginPath();
  ctx.moveTo(-cw * 0.34, -ch * 0.68);
  ctx.lineTo(-cw * 0.26, -ch * 1.02);
  ctx.lineTo(cw * 0.26, -ch * 1.02);
  ctx.lineTo(cw * 0.34, -ch * 0.68);
  ctx.closePath();
  ctx.fill();
  // orqa oyna
  const glass = ctx.createLinearGradient(0, -ch * 1.0, 0, -ch * 0.72);
  glass.addColorStop(0, '#5d84a8');
  glass.addColorStop(1, '#16222f');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-cw * 0.26, -ch * 0.72);
  ctx.lineTo(-cw * 0.2, -ch * 0.96);
  ctx.lineTo(cw * 0.2, -ch * 0.96);
  ctx.lineTo(cw * 0.26, -ch * 0.72);
  ctx.closePath();
  ctx.fill();
  // spoyler
  ctx.fillStyle = '#151515';
  ctx.fillRect(-cw * 0.46, -ch * 0.84, cw * 0.92, ch * 0.08);
  ctx.fillRect(-cw * 0.34, -ch * 0.8, cw * 0.06, ch * 0.14);
  ctx.fillRect(cw * 0.28, -ch * 0.8, cw * 0.06, ch * 0.14);
  // chiroqlar
  ctx.shadowColor = '#ff2d20';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#ff3b30';
  roundRect(ctx, -cw * 0.44, -ch * 0.5, cw * 0.24, ch * 0.11, 4);
  ctx.fill();
  roundRect(ctx, cw * 0.2, -ch * 0.5, cw * 0.24, ch * 0.11, 4);
  ctx.fill();
  ctx.shadowBlur = 0;
  // raqam
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = `bold ${Math.max(10, cw * 0.11)}px monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('QZ-01', 0, -ch * 0.36);
  ctx.restore();
}

export function RacerGame({ owned, onScore, onEnd }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ownedRef = useRef(owned);
  ownedRef.current = owned;
  const cbsRef = useRef({ onScore, onEnd });
  cbsRef.current = { onScore, onEnd };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const keys = { left: false, right: false };
    const pointers = new Map<number, 'left' | 'right'>();

    let pos = 0;
    let speed = 6000;
    let playerX = 0;
    let invuln = 0;
    let shieldLeft = hasItem(ownedRef.current, 'racer', 'shield') ? 1 : 0;
    let shake = 0;
    let flash = 0;
    let over = false;
    let last = performance.now();
    let raf = 0;
    let scoreTimer = 0;

    const cars: TrafficCar[] = Array.from({ length: 10 }, (_, i) => ({
      z: 16000 + i * 9500 + Math.random() * 6000,
      offset: Math.random() * 1.44 - 0.72,
      speed: MAX_SPEED * (0.32 + Math.random() * 0.32),
      color: CAR_COLORS[i % CAR_COLORS.length],
    }));

    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = down;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = down;
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);

    const sideOf = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return e.clientX - r.left < r.width / 2 ? 'left' : 'right';
    };
    const pdown = (e: PointerEvent) => {
      const s = sideOf(e);
      pointers.set(e.pointerId, s);
      keys[s] = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const pup = (e: PointerEvent) => {
      const s = pointers.get(e.pointerId);
      if (s) {
        pointers.delete(e.pointerId);
        keys[s] = [...pointers.values()].includes(s);
      }
    };
    canvas.addEventListener('pointerdown', pdown);
    canvas.addEventListener('pointerup', pup);
    canvas.addEventListener('pointercancel', pup);

    const scoreNow = () => Math.max(0, Math.floor(pos / 300));

    const crash = () => {
      if (invuln > 0 || over) return;
      if (shieldLeft > 0) {
        shieldLeft -= 1;
        invuln = 1.6;
        shake = 14;
        flash = 0.5;
        return;
      }
      over = true;
      cbsRef.current.onEnd(scoreNow());
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const { ctx, w, h } = fitCanvas(canvas);

      if (!over) {
        speed = Math.min(MAX_SPEED, speed + 1200 * dt);
        const kmh = speed / MAX_SPEED;

        // boshqarish
        const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        playerX += steer * 1.55 * dt * (0.35 + kmh * 0.65);
        // burilish markazdan tashqariga tortadi
        const cur = curveAt(Math.floor(pos / SEG_LEN)) / (ROAD_W * 0.03);
        playerX -= cur * 0.32 * dt * kmh;
        playerX = Math.max(-1.12, Math.min(1.12, playerX));
        pos += speed * dt;
        if (invuln > 0) invuln -= dt;

        // mashinalar
        for (const c of cars) {
          c.z += c.speed * dt;
          if (c.z < pos - 2500) {
            c.z = pos + 55000 + Math.random() * 60000;
            c.offset = Math.random() * 1.44 - 0.72;
            c.speed = MAX_SPEED * (0.32 + Math.random() * 0.32);
            c.color = CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)];
          }
          const dz = c.z - pos;
          if (dz > 650 && dz < 1150 && Math.abs(c.offset - playerX) < 0.34) crash();
        }
        if (Math.abs(playerX) > 1.02) {
          // yo‘l chekkasi — sekinlashtiradi
          speed = Math.max(5000, speed - 3500 * dt);
        }

        scoreTimer += dt;
        if (scoreTimer > 0.2) {
          scoreTimer = 0;
          cbsRef.current.onScore(scoreNow());
        }
      }

      if (shake > 0) shake = Math.max(0, shake - dt * 30);
      if (flash > 0) flash = Math.max(0, flash - dt);

      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);

      // Osmон
      const horizon = h * 0.48;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon);
      sky.addColorStop(0, '#1a1f3c');
      sky.addColorStop(0.55, '#7a3a63');
      sky.addColorStop(0.85, '#e2764a');
      sky.addColorStop(1, '#ffc27a');
      ctx.fillStyle = sky;
      ctx.fillRect(-20, -20, w + 40, horizon + 30);

      // quyosh
      const sunX = w * 0.62;
      const sunY = horizon - h * 0.06;
      const sunR = Math.max(40, Math.min(w, h) * 0.11);
      const sg = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.6);
      sg.addColorStop(0, 'rgba(255,214,140,.95)');
      sg.addColorStop(0.3, 'rgba(255,160,80,.55)');
      sg.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - sunR * 2.6, sunY - sunR * 2.6, sunR * 5.2, sunR * 5.2);
      ctx.fillStyle = 'rgba(255,236,190,.95)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // tog‘lar (parallaks)
      const baseIdx = Math.floor(pos / SEG_LEN);
      const parallax = playerX * 45 + (curveAt(baseIdx) / (ROAD_W * 0.03)) * 60;
      ctx.fillStyle = '#2a1f3d';
      ctx.beginPath();
      ctx.moveTo(-40, horizon);
      const peaks = 9;
      for (let i = 0; i <= peaks; i++) {
        const px = -40 + ((w + 80) / peaks) * i - parallax * 0.5;
        const ph = (i % 2 === 0 ? 0.19 : 0.1) * h * (0.75 + 0.25 * Math.sin(i * 2.1 + baseIdx * 0.01));
        ctx.lineTo(px, horizon - ph);
      }
      ctx.lineTo(w + 40, horizon);
      ctx.closePath();
      ctx.fill();

      // yer foni
      const ground = ctx.createLinearGradient(0, horizon, 0, h);
      ground.addColorStop(0, '#12261c');
      ground.addColorStop(1, '#0a1710');
      ctx.fillStyle = ground;
      ctx.fillRect(-20, horizon, w + 40, h - horizon + 20);

      // Yo‘l segmentlari
      const camY = CAM_H + hillY(pos);
      const camX = playerX * ROAD_W;
      let x = 0;
      let dx = -(curveAt(baseIdx) * ((pos % SEG_LEN) / SEG_LEN));
      const centers = new Map<number, { wx: number; z: number; yOff: number }>();

      for (let n = 0; n < DRAW; n++) {
        const idx = baseIdx + n;
        const zW1 = idx * SEG_LEN;
        const zW2 = zW1 + SEG_LEN;
        const dz1 = zW1 - pos;
        const dz2 = zW2 - pos;
        if (dz2 < 1) {
          x += dx;
          dx += curveAt(idx);
          continue;
        }
        const dzA = Math.max(1, dz1);
        const s1 = CAM_DEPTH / dzA;
        const s2 = CAM_DEPTH / dz2;
        const off1 = x - camX;
        const off2 = x + dx - camX;
        const sx1 = w / 2 + s1 * off1 * (w / 2);
        const sy1 = h / 2 - s1 * (hillY(zW1) - camY) * (h / 2);
        const sw1 = s1 * ROAD_W * (w / 2);
        const sx2 = w / 2 + s2 * off2 * (w / 2);
        const sy2 = h / 2 - s2 * (hillY(zW2) - camY) * (h / 2);
        const sw2 = s2 * ROAD_W * (w / 2);
        centers.set(idx, { wx: x, z: zW1, yOff: hillY(zW1) - camY });

        const alpha = Math.max(0, 1 - n / (DRAW * 0.98));
        ctx.globalAlpha = Math.min(1, alpha * 1.6);

        // o‘t
        ctx.fillStyle = (idx >> 1) % 2 === 0 ? '#153524' : '#11291c';
        ctx.fillRect(-20, sy2, w + 40, sy1 - sy2 + 1);

        // chekka (rumble)
        ctx.fillStyle = idx % 2 === 0 ? '#e7b94d' : '#f5f5f5';
        ctx.beginPath();
        ctx.moveTo(sx1 - sw1 * 1.16, sy1);
        ctx.lineTo(sx1 - sw1, sy1);
        ctx.lineTo(sx2 - sw2, sy2);
        ctx.lineTo(sx2 - sw2 * 1.16, sy2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx1 + sw1, sy1);
        ctx.lineTo(sx1 + sw1 * 1.16, sy1);
        ctx.lineTo(sx2 + sw2 * 1.16, sy2);
        ctx.lineTo(sx2 + sw2, sy2);
        ctx.closePath();
        ctx.fill();

        // asfalt
        ctx.fillStyle = idx % 2 === 0 ? '#24262b' : '#202227';
        ctx.beginPath();
        ctx.moveTo(sx1 - sw1, sy1);
        ctx.lineTo(sx1 + sw1, sy1);
        ctx.lineTo(sx2 + sw2, sy2);
        ctx.lineTo(sx2 - sw2, sy2);
        ctx.closePath();
        ctx.fill();

        // markaziy chiziq
        if (idx % 6 < 3) {
          ctx.fillStyle = 'rgba(255,255,255,.75)';
          ctx.beginPath();
          ctx.moveTo(sx1 - sw1 * 0.025, sy1);
          ctx.lineTo(sx1 + sw1 * 0.025, sy1);
          ctx.lineTo(sx2 + sw2 * 0.025, sy2);
          ctx.lineTo(sx2 - sw2 * 0.025, sy2);
          ctx.closePath();
          ctx.fill();
        } else if (idx % 6 === 3) {
          // yon chiziqlar
          ctx.strokeStyle = 'rgba(255,255,255,.35)';
          ctx.lineWidth = Math.max(0.6, sw1 * 0.02);
          ctx.beginPath();
          ctx.moveTo(sx1 - sw1 * 0.93, sy1);
          ctx.lineTo(sx2 - sw2 * 0.93, sy2);
          ctx.moveTo(sx1 + sw1 * 0.93, sy1);
          ctx.lineTo(sx2 + sw2 * 0.93, sy2);
          ctx.stroke();
        }

        x += dx;
        dx += curveAt(idx);
      }
      ctx.globalAlpha = 1;

      // ufq tumani
      const fog = ctx.createLinearGradient(0, horizon - 4, 0, horizon + h * 0.2);
      fog.addColorStop(0, 'rgba(255,170,110,.5)');
      fog.addColorStop(1, 'rgba(255,170,110,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(-20, horizon - 4, w + 40, h * 0.22);

      // Mashinalar (uzoqdan yaqinга)
      const visible = cars
        .filter((c) => c.z - pos > 250 && c.z - pos < DRAW * SEG_LEN)
        .sort((a, b) => b.z - a.z);
      for (const c of visible) {
        const idx = Math.floor(c.z / SEG_LEN);
        const center = centers.get(idx);
        const dz = c.z - pos;
        if (!center || dz < 200) continue;
        const s = CAM_DEPTH / dz;
        const wx = center.wx + c.offset * ROAD_W;
        const px = w / 2 + s * (wx - camX) * (w / 2);
        const py = h / 2 - s * center.yOff * (h / 2);
        const cw = s * 900 * (w / 2);
        if (cw < 2 || px < -cw || px > w + cw) continue;
        ctx.globalAlpha = Math.min(1, (dz / (DRAW * SEG_LEN)) * 2.2 + 0.25);
        drawTrafficCar(ctx, px, py, cw, c.color);
      }
      ctx.globalAlpha = 1;

      // O‘yinchi mashinasi
      if (invuln <= 0 || Math.floor(now / 80) % 2 === 0) {
        const cw = Math.min(w * 0.3, 190);
        const tilt = ((keys.right ? 1 : 0) - (keys.left ? 1 : 0)) * 0.055;
        drawPlayerCar(
          ctx,
          w / 2,
          h - Math.max(18, h * 0.055),
          cw,
          tilt,
          hasItem(ownedRef.current, 'racer', 'gold'),
          invuln > 0,
        );
      }

      // HUD: tezlik
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, 16, h - 74, 128, 54, 12);
      ctx.fill();
      ctx.fillStyle = '#E7B94D';
      ctx.font = 'bold 22px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${Math.round((speed / MAX_SPEED) * 240)}`, 28, h - 42);
      ctx.fillStyle = '#9a9a9a';
      ctx.font = '11px sans-serif';
      ctx.fillText('km/soat', 76, h - 42);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`${scoreNow()} m`, 28, h - 26);

      if (shieldLeft > 0) {
        ctx.fillStyle = 'rgba(79,195,247,.9)';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText('🛡 Himoya faol', w - 18, h - 36);
      }
      if (scoreTimer < 0.065 && scoreTimer > 0.045) {
        // nothing
      }

      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.6})`;
        ctx.fillRect(-20, -20, w + 40, h + 40);
      }
      ctx.restore();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      canvas.removeEventListener('pointerdown', pdown);
      canvas.removeEventListener('pointerup', pup);
      canvas.removeEventListener('pointercancel', pup);
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none select-none" />;
}
