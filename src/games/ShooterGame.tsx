import { useEffect, useRef } from 'react';
import { fitCanvas, hasItem, roundRect, type GameProps } from './shared';

// Snayper: cho‘ldagi poligon, harakatlanuvchi nishonlar, 45 soniya.
interface Target {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
  gold: boolean;
  drift: number;
  age: number;
}

interface Hole {
  x: number;
  y: number;
  life: number;
}

export function ShooterGame({ owned, onScore, onEnd }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ownedRef = useRef(owned);
  ownedRef.current = owned;
  const cbsRef = useRef({ onScore, onEnd });
  cbsRef.current = { onScore, onEnd };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const hasScope = hasItem(ownedRef.current, 'shooter', 'scope');
    const totalTime = 45 + (hasItem(ownedRef.current, 'shooter', 'time') ? 10 : 0);

    let w = window.innerWidth;
    let h = window.innerHeight;
    const horizon = () => h * 0.52;

    let timeLeft = totalTime;
    let score = 0;
    let combo = 0;
    let shots = 0;
    let hits = 0;
    let over = false;
    let last = performance.now();
    let raf = 0;
    let spawnTimer = 0.2;
    let recoil = 0;
    let flash = 0;
    let shake = 0;
    let lastScoreSent = -1;
    const targets: Target[] = [];
    const holes: Hole[] = [];
    const ptr = { x: w / 2, y: h / 2, down: false };

    const updateRect = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width || window.innerWidth;
      h = r.height || window.innerHeight;
    };
    updateRect();

    const spawn = () => {
      const maxR = Math.max(26, Math.min(w, h) * 0.075);
      const minR = Math.max(13, maxR * 0.42);
      const r = minR + Math.random() * (maxR - minR);
      const depth = (r - minR) / Math.max(1, maxR - minR);
      const gy = horizon() + 26 + depth * (h * 0.4);
      const x = r + 20 + Math.random() * Math.max(1, w - r * 2 - 40);
      targets.push({
        x,
        y: gy,
        r,
        life: 1.5 + depth * 1.1,
        maxLife: 1.5 + depth * 1.1,
        gold: Math.random() < 0.16,
        drift: (Math.random() - 0.5) * (60 + depth * 130),
        age: 0,
      });
    };

    const aimMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
    };

    const shoot = () => {
      if (over) return;
      shots += 1;
      recoil = 1;
      flash = 0.09;
      shake = 5;
      let best: Target | null = null;
      let bestD = Infinity;
      const bonusR = hasScope ? 1.3 : 1;
      for (const t of targets) {
        const d = Math.hypot(t.x - ptr.x, t.y - ptr.y);
        if (d <= t.r * bonusR && d < bestD) {
          best = t;
          bestD = d;
        }
      }
      if (best) {
        hits += 1;
        combo += 1;
        const rel = bestD / best.r;
        let pts = rel <= 0.32 ? 100 : rel <= 0.68 ? 75 : 50;
        if (best.gold) pts *= 2;
        pts = Math.round(pts * (1 + Math.min(combo, 10) * 0.1));
        score += pts;
        best.life = 0;
        targets.splice(targets.indexOf(best), 1);
      } else {
        combo = 0;
        holes.push({ x: ptr.x, y: ptr.y, life: 3.5 });
        if (holes.length > 24) holes.shift();
      }
    };

    const onDown = (e: PointerEvent) => {
      aimMove(e);
      ptr.down = true;
      shoot();
    };
    const onUp = () => {
      ptr.down = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        shoot();
      }
    };
    canvas.addEventListener('pointermove', aimMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);

    const drawScene = (ctx: CanvasRenderingContext2D, ww: number, hh: number) => {
      const hz = horizon();
      // osmon
      const sky = ctx.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, '#20304f');
      sky.addColorStop(0.5, '#8a5a5a');
      sky.addColorStop(0.85, '#e89b63');
      sky.addColorStop(1, '#ffd9a0');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, ww, hz + 2);

      // quyosh
      const sx = ww * 0.72;
      const sy = hz - hh * 0.09;
      const sr = Math.min(ww, hh) * 0.09;
      const sg = ctx.createRadialGradient(sx, sy, sr * 0.2, sx, sy, sr * 3.4);
      sg.addColorStop(0, 'rgba(255,235,180,.95)');
      sg.addColorStop(0.35, 'rgba(255,170,90,.45)');
      sg.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sx - sr * 3.4, sy - sr * 3.4, sr * 6.8, sr * 6.8);
      ctx.fillStyle = '#fff0c8';
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.55, 0, Math.PI * 2);
      ctx.fill();

      // uzoq tog‘lar
      ctx.fillStyle = '#4b3a4d';
      ctx.beginPath();
      ctx.moveTo(0, hz);
      for (let i = 0; i <= 10; i++) {
        const px = (ww / 10) * i;
        const py = hz - (i % 2 === 0 ? 0.16 : 0.08) * hh * (0.7 + 0.3 * Math.sin(i * 1.9));
        ctx.lineTo(px, py);
      }
      ctx.lineTo(ww, hz);
      ctx.closePath();
      ctx.fill();

      // qum
      const sand = ctx.createLinearGradient(0, hz, 0, hh);
      sand.addColorStop(0, '#b98454');
      sand.addColorStop(0.4, '#8a5f3a');
      sand.addColorStop(1, '#4d3522');
      ctx.fillStyle = sand;
      ctx.fillRect(0, hz, ww, hh - hz);

      // poligon chiziqlari
      ctx.strokeStyle = 'rgba(255,240,210,.12)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 9; i++) {
        const yy = hz + Math.pow(i / 9, 1.8) * (hh - hz);
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.lineTo(ww, yy);
        ctx.stroke();
      }
      // to‘siq (barrier) devori
      ctx.fillStyle = 'rgba(40,26,16,.65)';
      for (let i = 0; i < 6; i++) {
        const bw = ww / 6;
        const bh = 18 + (i % 2) * 8;
        ctx.fillRect(i * bw + 6, hz + hh * 0.12 - bh / 2, bw - 12, bh);
      }

      // tuman
      const fog = ctx.createLinearGradient(0, hz - 10, 0, hz + hh * 0.18);
      fog.addColorStop(0, 'rgba(255,190,120,.45)');
      fog.addColorStop(1, 'rgba(255,190,120,0)');
      ctx.fillStyle = fog;
      ctx.fillRect(0, hz - 10, ww, hh * 0.2);
    };

    const drawTarget = (ctx: CanvasRenderingContext2D, t: Target) => {
      const pop = Math.min(1, t.age / 0.14);
      const scale = 0.6 + 0.4 * pop;
      const r = t.r * scale;
      const fade = Math.min(1, t.life / 0.2);
      ctx.save();
      ctx.globalAlpha = fade;
      // tayanch
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = Math.max(3, r * 0.13);
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + r * 0.7);
      ctx.lineTo(t.x, t.y + r * 2.15);
      ctx.stroke();
      ctx.fillStyle = '#1f1f1f';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + r * 2.15, r * 0.7, r * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      // soya
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + r * 2.2, r * 0.9, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // metall disk
      const g = ctx.createRadialGradient(t.x - r * 0.3, t.y - r * 0.35, r * 0.1, t.x, t.y, r);
      if (t.gold) {
        g.addColorStop(0, '#fff3b0');
        g.addColorStop(0.55, '#e7b94d');
        g.addColorStop(1, '#8a6514');
      } else {
        g.addColorStop(0, '#e8e8e8');
        g.addColorStop(0.6, '#9a9a9a');
        g.addColorStop(1, '#4a4a4a');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(t.x, t.y, r, 0, Math.PI * 2);
      ctx.fill();
      // halqalar
      const ring = (k: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(t.x, t.y, r * k, 0, Math.PI * 2);
        ctx.fill();
      };
      ring(0.78, t.gold ? '#b8860b' : '#f5f5f5');
      ring(0.56, t.gold ? '#ffdf80' : '#d33a2c');
      ring(0.34, t.gold ? '#b8860b' : '#f5f5f5');
      ring(0.15, t.gold ? '#ffdf80' : '#d33a2c');
      // yorqin aks
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath();
      ctx.ellipse(t.x - r * 0.35, t.y - r * 0.4, r * 0.28, r * 0.14, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const f = fitCanvas(canvas);
      const ctx = f.ctx;
      w = f.w;
      h = f.h;

      if (!over) {
        timeLeft -= dt;
        if (timeLeft <= 0) {
          timeLeft = 0;
          over = true;
          cbsRef.current.onEnd(score);
        } else {
          spawnTimer -= dt;
          if (spawnTimer <= 0) {
            if (targets.length < 3) spawn();
            spawnTimer = 0.42 + Math.random() * 0.5;
          }
          for (let i = targets.length - 1; i >= 0; i--) {
            const t = targets[i];
            t.age += dt;
            t.life -= dt;
            t.x += t.drift * dt;
            if (t.x < t.r + 12) {
              t.x = t.r + 12;
              t.drift = Math.abs(t.drift);
            }
            if (t.x > w - t.r - 12) {
              t.x = w - t.r - 12;
              t.drift = -Math.abs(t.drift);
            }
            if (t.life <= 0) {
              combo = 0;
              targets.splice(i, 1);
            }
          }
          for (let i = holes.length - 1; i >= 0; i--) {
            holes[i].life -= dt;
            if (holes[i].life <= 0) holes.splice(i, 1);
          }
          if (score !== lastScoreSent) {
            lastScoreSent = score;
            cbsRef.current.onScore(score);
          }
        }
      }

      if (recoil > 0) recoil = Math.max(0, recoil - dt * 7);
      if (flash > 0) flash = Math.max(0, flash - dt);
      if (shake > 0) shake = Math.max(0, shake - dt * 40);

      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      drawScene(ctx, w, h);

      // o‘q izlari
      for (const ho of holes) {
        ctx.globalAlpha = Math.min(1, ho.life);
        ctx.fillStyle = '#16110d';
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,230,200,.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ho.x, ho.y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // nishonlar (uzoqdan yaqinga)
      const sorted = [...targets].sort((a, b) => a.r - b.r);
      for (const t of sorted) drawTarget(ctx, t);

      // nishon (crosshair)
      const cx = ptr.x;
      const cy = ptr.y + recoil * 10;
      const chR = 22 + recoil * 8;
      ctx.strokeStyle = hasScope ? '#ff4d4d' : '#f5f5f5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, chR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        ctx.moveTo(cx + Math.cos(a) * (chR - 8), cy + Math.sin(a) * (chR - 8));
        ctx.lineTo(cx + Math.cos(a) * (chR + 10), cy + Math.sin(a) * (chR + 10));
      }
      ctx.stroke();
      ctx.fillStyle = hasScope ? '#ff4d4d' : '#E7B94D';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();

      if (flash > 0) {
        const fg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 70);
        fg.addColorStop(0, 'rgba(255,240,200,.95)');
        fg.addColorStop(1, 'rgba(255,200,100,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(cx - 80, cy - 80, 160, 160);
      }

      // HUD
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, 14, 14, 168, 74, 12);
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
      ctx.fillText(`Aniqlik: ${shots ? Math.round((hits / shots) * 100) : 0}%  ·  Combo x${combo}`, 26, 68);
      // vaqt chizig‘i
      const barW = Math.min(w - 28, 320);
      const bx = w - barW - 14;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      roundRect(ctx, bx, 22, barW, 26, 10);
      ctx.fill();
      const pct = Math.max(0, timeLeft / totalTime);
      ctx.fillStyle = pct > 0.25 ? '#E7B94D' : '#ef4444';
      roundRect(ctx, bx + 4, 26, (barW - 8) * pct, 18, 7);
      ctx.fill();
      ctx.fillStyle = '#090909';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.ceil(timeLeft)}s`, bx + barW / 2, 40);
      ctx.restore();
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointermove', aimMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return <canvas ref={canvasRef} className="w-full h-full block touch-none select-none cursor-crosshair" />;
}
