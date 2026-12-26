import type { QuizSeason } from '../types/domain';

export function formatCoins(value: number): string {
  return Math.floor(value || 0).toLocaleString('uz-UZ').replace(/,/g, ' ');
}

export function formatCompact(value: number): string {
  const n = Math.floor(value || 0);
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return formatCoins(n);
}

export function todayKey(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

export function formatCountdown(endsAtMs: number, nowMs: number): string {
  const diff = Math.max(0, endsAtMs - nowMs);
  if (diff === 0) return 'Tugagan';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}k ${String(hours).padStart(2, '0')}s ${String(mins).padStart(2, '0')}d`;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function buildShareUrl(params: Record<string, string>): string {
  const url = new URL(window.location.href);
  url.search = '';
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return url.toString();
}

/**
 * Generates a high-resolution shareable PNG result card for Winter Tree or Summer Island Friend Quiz.
 */
export function downloadQuizResultCard(opts: {
  season: QuizSeason;
  creatorName: string;
  takerName: string;
  quizTitle: string;
  correct: number;
  wrong: number;
  total: number;
  percent: number;
  verdict: string;
}): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isWinter = opts.season === 'winter';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  if (isWinter) {
    grad.addColorStop(0, '#091526');
    grad.addColorStop(0.55, '#122A46');
    grad.addColorStop(1, '#08111E');
  } else {
    grad.addColorStop(0, '#0D89B8');
    grad.addColorStop(0.55, '#2BC0D1');
    grad.addColorStop(1, '#0B5E85');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle decorative sky particles
  if (isWinter) {
    for (let i = 0; i < 90; i++) {
      const x = (i * 197) % canvas.width;
      const y = (i * 313) % canvas.height;
      const r = 1.5 + (i % 4) * 1.1;
      ctx.fillStyle = `rgba(245,250,255,${0.25 + (i % 5) * 0.12})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const sunGrad = ctx.createRadialGradient(840, 220, 20, 840, 220, 260);
    sunGrad.addColorStop(0, 'rgba(255, 240, 178, 0.95)');
    sunGrad.addColorStop(0.4, 'rgba(255, 220, 125, 0.35)');
    sunGrad.addColorStop(1, 'rgba(255, 220, 125, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(840, 220, 260, 0, Math.PI * 2);
    ctx.fill();
  }

  // Central translucent card
  ctx.fillStyle = isWinter ? 'rgba(11, 23, 40, 0.78)' : 'rgba(6, 48, 70, 0.62)';
  ctx.strokeStyle = isWinter ? 'rgba(231, 185, 77, 0.45)' : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  roundRect(ctx, 84, 110, 912, 1130, 44);
  ctx.fill();
  ctx.stroke();

  // Brand Header
  ctx.fillStyle = '#E7B94D';
  ctx.font = '700 40px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('QAZNA', 540, 210);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(isWinter ? 'Qishki Archa · Friend Quiz' : 'Yozgi Orol · Friend Quiz', 540, 258);

  // Visual Emblem (Tree or Island silhouette)
  if (isWinter) {
    drawCanvasTree(ctx, 540, 560, opts.correct);
  } else {
    drawCanvasIsland(ctx, 540, 560, opts.correct);
  }

  // Title & Creator
  ctx.fillStyle = '#F5F5F5';
  ctx.font = '700 44px "Outfit", sans-serif';
  ctx.fillText(opts.quizTitle.slice(0, 28), 540, 740);

  ctx.fillStyle = 'rgba(245,245,245,0.75)';
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${opts.takerName} · ${opts.creatorName} testi`, 540, 795);

  // Big percentage
  ctx.fillStyle = isWinter ? '#E7B94D' : '#FFE484';
  ctx.font = '700 132px "JetBrains Mono", monospace';
  ctx.fillText(`${opts.percent}%`, 540, 945);

  // Verdict
  ctx.fillStyle = '#F5F5F5';
  ctx.font = '600 34px "Outfit", sans-serif';
  ctx.fillText(opts.verdict, 540, 1015);

  // Correct / Wrong counts
  ctx.fillStyle = 'rgba(245,245,245,0.85)';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.fillText(`To‘g‘ri: ${opts.correct}  ·  Noto‘g‘ri: ${opts.wrong}  ·  Jami: ${opts.total}`, 540, 1085);

  // Footer link
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(window.location.host || 'qazna.app', 540, 1175);

  const link = document.createElement('a');
  link.download = `qazna-quiz-${opts.season}-${opts.percent}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCanvasTree(ctx: CanvasRenderingContext2D, cx: number, cy: number, ornaments: number) {
  // Trunk
  ctx.fillStyle = '#5C3A21';
  ctx.fillRect(cx - 22, cy + 75, 44, 52);
  // 3 Pine tiers
  const tiers = [
    { top: cy - 175, base: cy - 55, half: 78, col: '#1C6B4E' },
    { top: cy - 105, base: cy + 25, half: 118, col: '#165840' },
    { top: cy - 30, base: cy + 88, half: 152, col: '#0F4533' },
  ];
  tiers.forEach((t) => {
    ctx.fillStyle = t.col;
    ctx.beginPath();
    ctx.moveTo(cx, t.top);
    ctx.lineTo(cx - t.half, t.base);
    ctx.lineTo(cx + t.half, t.base);
    ctx.closePath();
    ctx.fill();
  });
  // Ornaments
  const coords = [
    [0, -110], [-36, -65], [38, -60], [-68, -10], [0, -10], [72, -6],
    [-92, 46], [-32, 42], [35, 48], [94, 50], [-56, 70], [54, 72],
    [-16, -135], [22, -32], [-10, 68],
  ];
  const palette = ['#E7B94D', '#E2E8F0', '#F87171', '#60A5FA', '#FDE68A'];
  for (let i = 0; i < Math.min(ornaments, coords.length); i++) {
    const [dx, dy] = coords[i];
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  // Top star
  if (ornaments > 0) {
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(cx, cy - 188, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCanvasIsland(ctx: CanvasRenderingContext2D, cx: number, cy: number, unlocked: number) {
  // Lagoon ring
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 58, 210, 68, 0, 0, Math.PI * 2);
  ctx.fill();
  // Sand dome
  ctx.fillStyle = '#F4D388';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 48, 175, 55, 0, 0, Math.PI * 2);
  ctx.fill();
  // Lush grass cap
  ctx.fillStyle = '#36A86B';
  ctx.beginPath();
  ctx.ellipse(cx - 10, cy + 28, 128, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  // Palm if unlocked >= 1
  if (unlocked >= 1) {
    ctx.strokeStyle = '#8B5A2B';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cx - 55, cy + 22);
    ctx.quadraticCurveTo(cx - 75, cy - 55, cx - 35, cy - 110);
    ctx.stroke();
    ctx.fillStyle = '#22C55E';
    for (let a = 0; a < 5; a++) {
      ctx.save();
      ctx.translate(cx - 35, cy - 110);
      ctx.rotate(-1.8 + a * 0.9);
      ctx.beginPath();
      ctx.ellipse(38, 0, 42, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Bungalow if unlocked >= 6
  if (unlocked >= 6) {
    ctx.fillStyle = '#D9A76A';
    ctx.fillRect(cx + 15, cy - 22, 68, 42);
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.moveTo(cx + 5, cy - 22);
    ctx.lineTo(cx + 49, cy - 62);
    ctx.lineTo(cx + 93, cy - 22);
    ctx.closePath();
    ctx.fill();
  }
  // Marker orbs for unlocked count
  const palette = ['#FDE047', '#FB7185', '#34D399', '#FDBA74', '#38BDF8'];
  for (let i = 0; i < Math.min(unlocked, 10); i++) {
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.arc(cx - 125 + i * 28, cy + 52 + (i % 2) * 14, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}
