import { useEffect, useRef } from 'react';
import { fitCanvas, hasItem, roundRect, type GameProps } from './shared';

// Basketbol: yon tomondan, to‘pni tortib otasiz. 10 ta to‘p (+3 buyum bilan).
const GRAVITY = 2100;

export function HoopsGame({ owned, onScore, onEnd }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ownedRef = useRef(owned);
  ownedRef.current = owned;
  const cbsRef = useRef({ onScore, onEnd });
  cbsRef.current = { onScore, onEnd };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const hasLine = hasItem(ownedRef.current, 'hoops', 'line');
    const totalBalls = 10 + (hasItem(ownedRef.current, 'hoops', 'balls') ? 3 : 0);

    let w = window.innerWidth;
    let h = window.innerHeight;

    const metrics = () => {
      const floorY = h * 0.86;
      const rimHalf = Math.max(30, Math.min(w * 0.07, 50));
      const hoopX = Math.min(w * 0.78, w - rimHalf - 46);
      const hoopY = h * 0.34;
      const ballR = Math.max(15, Math.min(w * 0.028, 22));
      return { floorY, rimHalf, hoopX, hoopY, ballR, bbX: hoopX + rimHalf + 8 };
    };

    let m = metrics();
    let score = 0;
    let ballsLeft = totalBalls;
    let shots = 0;
    let over = false;
    let last = performance.now();
    let raf = 0;

    // to‘p holati
    let bx = w * 0.18;
    let by = m.floorY - m.ballR - 20;
    let bvx = 0;
    let bvy = 0;
    let inAir = false;
    let scoredThisShot = false;
    let touchedRim = false;
    let restTimer = 0;
    let shotTime = 0;
    let resetTimer = 0;
    let netWave = 0;
    let ballRot = 0;

    const drag = { active: false, sx: 0, sy: 0, cx: 0, cy: 0 };
    const prev = { y: 0 };

    const resetBall = () => {
      m = metrics();
      bx = w * 0.18;
      by = m.floorY - m.ballR - 20;
      bvx = 0;
      bvy = 0;
      inAir = false;
      scoredThisShot = false;
      touchedRim = false;
      restTimer = 0;
      shotTime = 0;
      if (ballsLeft <= 0 && !over) {
        over = true;
        cbsRef.current.onEnd(score);
      }
    };

    const nextBall = () => {
      if (resetTimer > 0) return;
      resetTimer = 0.45;
      window.setTimeout(() => {
        resetTimer = 0;
        resetBall();
      }, 450);
    };

    const pos = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onDown = (e: PointerEvent) => {
      if (inAir || over) return;
      const p = pos(e);
      drag.active = true;
      drag.sx = p.x;
      drag.sy = p.y;
      drag.cx = p.x;
      drag.cy = p.y;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!drag.active) return;
      const p = pos(e);
      drag.cx = p.x;
      drag.cy = p.y;
    };
    const onUp = () => {
      if (!drag.active) return;
      drag.active = false;
      const dx = drag.cx - drag.sx;
      const dy = drag.cy - drag.sy;
      const len = Math.hypot(dx, dy);
      if (len < 24) return;
      const power = Math.min(1900, len * 4.6);
      bvx = (dx / len) * power;
      bvy = (dy / len) * power;
      inAir = true;
      shots += 1;
      ballsLeft -= 1;
      shotTime = 0;
      scoredThisShot = false;
      touchedRim = false;
      restTimer = 0;
      prev.y = by;
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);

    const simulate = (x0: number, y0: number, vx0: number, vy0: number, steps: number) => {
      const pts: Array<{ x: number; y: number }> = [];
      let x = x0;
      let y = y0;
      let vx = vx0;
      let vy = vy0;
      const dt = 0.045;
      for (let i = 0; i < steps; i++) {
        vx *= 0.999;
        vy += GRAVITY * dt;
        x += vx * dt;
        y += vy * dt;
        if (y < m.ballR) {
          y = m.ballR;
          vy = Math.abs(vy) * 0.5;
        }
        pts.push({ x, y });
        if (y > m.floorY - m.ballR) break;
      }
      return pts;
    };

    const step = (dt: number) => {
      const floorTop = m.floorY - m.ballR;
      if (!inAir) {
        by = floorTop;
        return;
      }
      shotTime += dt;
      prev.y = by;
      bvx *= 0.999;
      bvy += GRAVITY * dt;
      bx += bvx * dt;
      by += bvy * dt;
      ballRot += (bvx * dt) / m.ballR;

      // devorlar
      if (bx < m.ballR) {
        bx = m.ballR;
        bvx = Math.abs(bvx) * 0.55;
      }
      if (bx > w - m.ballR) {
        bx = w - m.ballR;
        bvx = -Math.abs(bvx) * 0.55;
      }
      if (by < m.ballR) {
        by = m.ballR;
        bvy = Math.abs(bvy) * 0.5;
      }

      // taxta
      if (by > m.hoopY - h * 0.16 && by < m.hoopY + m.rimHalf * 1.1) {
        if (bx + m.ballR > m.bbX) {
          bx = m.bbX - m.ballR;
          bvx = -Math.abs(bvx) * 0.5;
          touchedRim = true;
        }
      }

      // halqa uchlari
      const rimR = Math.max(6, m.rimHalf * 0.16);
      for (const rx of [m.hoopX - m.rimHalf, m.hoopX + m.rimHalf]) {
        const dx = bx - rx;
        const dy = by - m.hoopY;
        const dist = Math.hypot(dx, dy);
        const minD = m.ballR + rimR;
        if (dist < minD && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          bx = rx + nx * minD;
          by = m.hoopY + ny * minD;
          const vn = bvx * nx + bvy * ny;
          if (vn < 0) {
            bvx -= 1.55 * vn * nx;
            bvy -= 1.55 * vn * ny;
            bvx *= 0.72;
            bvy *= 0.72;
          }
          touchedRim = true;
        }
      }

      // savat
      if (
        !scoredThisShot &&
        bvy > 0 &&
        prev.y <= m.hoopY &&
        by > m.hoopY &&
        bx > m.hoopX - m.rimHalf + 6 &&
        bx < m.hoopX + m.rimHalf - 6
      ) {
        scoredThisShot = true;
        const swish = !touchedRim;
        score += swish ? 150 : 100;
        netWave = 1;
        cbsRef.current.onScore(score);
        nextBall();
      }

      // polga tegdi
      if (by >= floorTop) {
        by = floorTop;
        if (Math.abs(bvy) > 180) {
          bvy = -Math.abs(bvy) * 0.52;
          bvx *= 0.8;
        } else {
          bvy = 0;
          bvx *= 0.9;
          if (!scoredThisShot) restTimer += dt;
          if (restTimer > 0.28 || Math.abs(bvx) < 20) {
            if (!scoredThisShot) {
              inAir = false;
              nextBall();
            }
          }
        }
      }
      if (shotTime > 4.2 && !scoredThisShot) {
        inAir = false;
        nextBall();
      }
    };

    const draw = (ctx: CanvasRenderingContext2D) => {
      const { floorY, hoopX, hoopY, rimHalf, ballR, bbX } = m;
      // sportzal foni
      const wall = ctx.createLinearGradient(0, 0, 0, floorY);
      wall.addColorStop(0, '#0c111c');
      wall.addColorStop(0.55, '#141d30');
      wall.addColorStop(1, '#0d1522');
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, floorY);

      // chiroqlar
      for (let i = 0; i < 3; i++) {
        const lx = w * (0.2 + i * 0.3);
        const lg = ctx.createRadialGradient(lx, 0, 4, lx, 0, h * 0.5);
        lg.addColorStop(0, 'rgba(200,225,255,.16)');
        lg.addColorStop(1, 'rgba(200,225,255,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lx - h * 0.5, 0, h, h * 0.5);
      }

      // tomoshabinlar
      ctx.fillStyle = 'rgba(30,42,66,.9)';
      ctx.fillRect(0, floorY * 0.5, w, floorY * 0.16);
      for (let i = 0; i < 70; i++) {
        const cx = ((i * 47) % w) + ((i * 13) % 7) - 3;
        const cy = floorY * 0.51 + ((i * 29) % Math.max(1, floorY * 0.13));
        ctx.fillStyle = ['#f87171', '#60a5fa', '#fbbf24', '#34d399', '#a78bfa', '#e5e7eb'][i % 6];
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // pol (parket)
      const wood = ctx.createLinearGradient(0, floorY, 0, h);
      wood.addColorStop(0, '#c98d4b');
      wood.addColorStop(0.4, '#a86c33');
      wood.addColorStop(1, '#6e431c');
      ctx.fillStyle = wood;
      ctx.fillRect(0, floorY, w, h - floorY);
      ctx.strokeStyle = 'rgba(60,35,10,.25)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const yy = floorY + Math.pow(i / 16, 1.5) * (h - floorY);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(w, yy);
        ctx.stroke();
      }
      // chegaralash chizig‘i
      ctx.strokeStyle = 'rgba(255,255,255,.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, floorY);
      ctx.lineTo(w, floorY);
      ctx.stroke();

      // ustun va taxta
      const poleX = hoopX + rimHalf + 40;
      ctx.fillStyle = '#39414f';
      ctx.fillRect(poleX, hoopY - h * 0.18, 12, floorY - (hoopY - h * 0.18));
      ctx.fillStyle = '#4b5566';
      ctx.fillRect(poleX - 14, floorY - 10, 42, 12);

      // taxta
      const bbW = 12;
      const bbTop = hoopY - h * 0.17;
      const bbBot = hoopY + rimHalf * 1.15;
      const bbg = ctx.createLinearGradient(bbX, 0, bbX + bbW, 0);
      bbg.addColorStop(0, '#dfe7f2');
      bbg.addColorStop(1, '#9fb0c8');
      ctx.fillStyle = bbg;
      roundRect(ctx, bbX, bbTop, bbW, bbBot - bbTop, 4);
      ctx.fill();
      ctx.strokeStyle = '#e04b3a';
      ctx.lineWidth = 3;
      ctx.strokeRect(bbX - 1, hoopY - rimHalf * 1.2, bbW + 2, rimHalf * 1.2);

      // halqa
      const rimG = ctx.createLinearGradient(0, hoopY - rimHalf * 0.4, 0, hoopY + rimHalf * 0.4);
      rimG.addColorStop(0, '#ff7a3d');
      rimG.addColorStop(1, '#b93a12');
      ctx.strokeStyle = rimG;
      ctx.lineWidth = Math.max(6, rimHalf * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hoopX - rimHalf, hoopY);
      ctx.lineTo(hoopX + rimHalf, hoopY);
      ctx.stroke();
      // to‘r
      const netLen = rimHalf * 1.5;
      const wave = Math.sin(netWave * 14) * netWave * 9;
      ctx.strokeStyle = 'rgba(245,245,245,.85)';
      ctx.lineWidth = 1.4;
      const segs = 7;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const topX = hoopX - rimHalf + t * rimHalf * 2;
        const botX = hoopX - rimHalf * 0.55 + t * rimHalf * 1.1;
        ctx.beginPath();
        ctx.moveTo(topX, hoopY + 2);
        ctx.quadraticCurveTo((topX + botX) / 2 + wave * 0.5, hoopY + netLen * 0.55, botX + wave, hoopY + netLen);
        ctx.stroke();
      }
      for (let j = 1; j <= 3; j++) {
        const t = j / 4;
        ctx.beginPath();
        ctx.moveTo(hoopX - rimHalf + t * rimHalf * 0.6 + wave * t, hoopY + netLen * t);
        ctx.quadraticCurveTo(hoopX + wave * t, hoopY + netLen * t + 5, hoopX + rimHalf - t * rimHalf * 0.6 + wave * t, hoopY + netLen * t);
        ctx.stroke();
      }

      // nishon chizig‘i (buyum)
      if (drag.active && hasLine && !inAir) {
        const dx = drag.cx - drag.sx;
        const dy = drag.cy - drag.sy;
        const len = Math.hypot(dx, dy);
        if (len > 24) {
          const power = Math.min(1900, len * 4.6);
          const pts = simulate(bx, by, (dx / len) * power, (dy / len) * power, 26);
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          for (let i = 3; i < pts.length; i += 2) {
            ctx.beginPath();
            ctx.arc(pts[i].x, pts[i].y, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // tortish strelkasi
      if (drag.active && !inAir) {
        const dx = drag.cx - drag.sx;
        const dy = drag.cy - drag.sy;
        ctx.strokeStyle = 'rgba(231,185,77,.85)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + dx, by + dy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // to‘p soyasi
      if (inAir) {
        const sy = floorY;
        const sh = Math.max(0.15, 1 - (sy - by) / (h * 0.7));
        ctx.fillStyle = `rgba(0,0,0,${0.3 * sh})`;
        ctx.beginPath();
        ctx.ellipse(bx, sy + 2, ballR * 1.1 * sh + 6, ballR * 0.28 * sh + 2, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // to‘p
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ballRot);
      const bg = ctx.createRadialGradient(-ballR * 0.35, -ballR * 0.35, ballR * 0.15, 0, 0, ballR);
      bg.addColorStop(0, '#ffb066');
      bg.addColorStop(0.55, '#e8651c');
      bg.addColorStop(1, '#8a2f07');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,15,5,.85)';
      ctx.lineWidth = Math.max(1.4, ballR * 0.09);
      ctx.beginPath();
      ctx.arc(0, 0, ballR, 0, Math.PI * 2);
      ctx.moveTo(-ballR, 0);
      ctx.lineTo(ballR, 0);
      ctx.moveTo(0, -ballR);
      ctx.lineTo(0, ballR);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, ballR * 0.55, ballR, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // HUD
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, 14, 14, 150, 62, 12);
      ctx.fill();
      ctx.fillStyle = '#E7B94D';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${score}`, 26, 46);
      ctx.fillStyle = '#9a9a9a';
      ctx.font = '11px sans-serif';
      ctx.fillText('ball', 26 + ctx.measureText(`${score}`).width + 32, 46);
      ctx.fillStyle = '#fff';
      ctx.font = '12px sans-serif';
      ctx.fillText(`To‘plar: ${Math.max(0, ballsLeft)} / ${totalBalls}`, 26, 66);

      if (!inAir && !drag.active && ballsLeft > 0 && !over) {
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('To‘pni tortib, yuqoriga-oyiga otasiz', w / 2, floorY + (h - floorY) * 0.55);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const f = fitCanvas(canvas);
      w = f.w;
      h = f.h;
      m = metrics();
      if (netWave > 0) netWave = Math.max(0, netWave - dt * 2.2);
      step(dt);
      draw(f.ctx);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none select-none" />;
}
