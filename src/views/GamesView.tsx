import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  ExternalLink,
  Gamepad2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  ShoppingCart,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { errorText, rpc } from '../lib/api';
import { formatCoins } from '../lib/economy';
import { GAME_META, estimateGameCoins, gameMeta, type GameMeta } from '../lib/games';
import type { GameKey } from '../games/shared';
import type { UserProfile } from '../types/domain';

interface RewardResult {
  loading: boolean;
  reward?: number;
  dailyLeft?: number;
  dailyLimit?: number;
  error?: string;
}

interface RewardResponse {
  profile: UserProfile;
  reward: number;
  dailyLeft: number;
  dailyLimit: number;
}

function iframeSrc(key: GameKey, owned: Set<string>): string {
  if (key === 'street') {
    return `/games/street/index.html${owned.has('game:street:nitro') ? '?nitro=1' : ''}`;
  }
  return `/games/chess/index.html${owned.has('game:chess:easy') ? '?easy=1' : ''}`;
}

const bestKey = (k: GameKey) => `qazna_game_best_${k}`;
const readBest = (k: GameKey): number => {
  try {
    return Number(localStorage.getItem(bestKey(k)) || 0) || 0;
  } catch {
    return 0;
  }
};

export function GamesView() {
  const { profile, user, openAuth, displayCoins, applyProfile, notify } = useApp();
  const [active, setActive] = useState<GameKey | null>(null);
  const [runId, setRunId] = useState(0);
  const [score, setScore] = useState(0);
  const [result, setResult] = useState<RewardResult | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [buying, setBuying] = useState<string | null>(null);
  const [isFull, setIsFull] = useState(false);
  const [bests, setBests] = useState<Record<string, number>>({});
  const shellRef = useRef<HTMLDivElement>(null);
  const endedRef = useRef(false);

  const owned = useMemo(() => new Set(profile?.inventory ?? []), [profile?.inventory]);
  const meta: GameMeta | null = active ? gameMeta(active) : null;

  useEffect(() => {
    const b: Record<string, number> = {};
    for (const g of GAME_META) b[g.key] = readBest(g.key);
    setBests(b);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const closeGame = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    setActive(null);
    setShopOpen(false);
    setResult(null);
    setScore(0);
    endedRef.current = false;
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = shellRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen?.();
    } catch {
      // Ba’zi brauzerlar to‘liq ekranni qo‘llamaydi — o‘yin baribir butun ekranni egallaydi
    }
  }, []);

  const openGame = (key: GameKey) => {
    if (!user || !profile) {
      openAuth();
      return;
    }
    setActive(key);
    setShopOpen(false);
    setResult(null);
    setScore(0);
    endedRef.current = false;
    setRunId((n) => n + 1);
  };

  const handleEnd = async (key: GameKey, finalScore: number) => {
    const prevBest = readBest(key);
    if (finalScore > prevBest) {
      try {
        localStorage.setItem(bestKey(key), String(finalScore));
      } catch {
        // ignore
      }
      setBests((b) => ({ ...b, [key]: finalScore }));
    }
    setResult({ loading: true });
    try {
      const res = await rpc<RewardResponse>('game_reward', { p_game: key, p_score: finalScore });
      applyProfile(res.profile);
      setResult({ loading: false, reward: res.reward, dailyLeft: res.dailyLeft, dailyLimit: res.dailyLimit });
    } catch (e) {
      setResult({ loading: false, error: errorText(e) });
    }
  };

  useEffect(() => {
    if (!active || !meta?.embed) return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const d = e.data as { source?: string; type?: string; score?: number; message?: string } | null;
      if (!d || d.source !== 'qazna-game') return;
      if (d.type === 'end' && typeof d.score === 'number' && !endedRef.current) {
        endedRef.current = true;
        const s = Math.max(0, Math.round(d.score));
        setScore(s);
        void handleEnd(active, s);
      } else if (d.type === 'info' && d.message) {
        notify(d.message, 'info');
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, meta]);

  const replay = () => {
    setResult(null);
    setScore(0);
    endedRef.current = false;
    setRunId((n) => n + 1);
  };

  const buyItem = async (game: GameKey, itemId: string) => {
    if (!user) {
      openAuth();
      return;
    }
    setBuying(itemId);
    try {
      const p = await rpc<UserProfile>('game_buy', { p_game: game, p_item: itemId });
      applyProfile(p);
      notify('Buyum olindi. Keyingi o‘yinda faol bo‘ladi.', 'success');
    } catch (e) {
      notify(errorText(e), 'error');
    } finally {
      setBuying(null);
    }
  };

  if (!meta) {
    return (
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Gamepad2 className="w-5 h-5 text-[#E7B94D]" />
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#888888]">Gaming</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">O‘yinlar</h1>
            <p className="text-sm text-[#9a9a9a] mt-1">
              O‘ynang, ball yig‘ing — coinlar sayt balansingizga tushadi. O‘yin ichidagi buyumlarni ham coin bilan olasiz.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 rounded-xl bg-[#151515] border border-[#242424] px-3.5 py-2">
            <Coins className="w-4 h-4 text-[#E7B94D]" />
            <span className="font-mono font-semibold text-[#E7B94D] tabular-nums">{formatCoins(displayCoins)}</span>
            <span className="text-[11px] text-[#888888]">coin</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_META.map((g) => (
            <div
              key={g.key}
              className="rounded-2xl border border-[#232323] overflow-hidden bg-[#121212] flex flex-col"
            >
              <div
                className="relative h-36 flex items-end p-4"
                style={{ background: `radial-gradient(120% 120% at 15% 10%, ${g.from}, ${g.to})` }}
              >
                <span className="absolute right-4 top-3 text-5xl drop-shadow-lg select-none">{g.emoji}</span>
                <div>
                  <div className="font-display text-xl font-bold text-white">{g.title}</div>
                  <div className="text-[11px] text-white/75">{g.subtitle}</div>
                </div>
              </div>
              <div className="p-4 flex flex-col gap-3 flex-1">
                <p className="text-sm text-[#b5b5b5] leading-relaxed">{g.desc}</p>
                <div className="text-[11px] text-[#E7B94D]/90 bg-[#1a1710] border border-[#E7B94D]/20 rounded-lg px-2.5 py-1.5">
                  {g.rateText}
                </div>
                <div className="flex items-center justify-between mt-auto pt-1">
                  <span className="text-[11px] text-[#888888] flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5" /> Eng yaxshi: {bests[g.key] || 0}
                  </span>
                  <button
                    onClick={() => openGame(g.key)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold hover:bg-[#F3CC6C] transition-colors"
                  >
                    <Play className="w-4 h-4" /> O‘ynash
                  </button>
                </div>
              </div>
            </div>
          ))}
          <a
            href="https://krunker.io"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl border border-[#232323] overflow-hidden bg-[#121212] flex flex-col"
          >
            <div
              className="relative h-36 flex items-end p-4"
              style={{ background: 'radial-gradient(120% 120% at 15% 10%, #7f1d1d, #111827)' }}
            >
              <span className="absolute right-4 top-3 text-5xl drop-shadow-lg select-none">🔫</span>
              <div>
                <div className="font-display text-xl font-bold text-white">Krunker.io</div>
                <div className="text-[11px] text-white/75">Brauzerdagi 3D otishma · onlayn</div>
              </div>
            </div>
            <div className="p-4 flex flex-col gap-3 flex-1">
              <p className="text-sm text-[#b5b5b5] leading-relaxed">
                Mashhur onlayn 3D otishma o‘yini. Krunker sayti o‘zini boshqa sayt ichida ochishga ruxsat bermaydi,
                shuning uchun u yangi oynada ochiladi.
              </p>
              <div className="text-[11px] text-[#9a9a9a] bg-[#181818] border border-[#262626] rounded-lg px-2.5 py-1.5">
                Tashqi o‘yin — QAZNA coinlari bu o‘yinda ishlamaydi
              </div>
              <div className="flex items-center justify-between mt-auto pt-1">
                <span className="text-[11px] text-[#888888]">krunker.io</span>
                <span className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-xl bg-[#E7B94D] text-[#090909] text-sm font-semibold">
                  <ExternalLink className="w-4 h-4" /> Yangi oynada ochish
                </span>
              </div>
            </div>
          </a>
        </div>
      </div>
    );
  }

  return (
    <>
      {!active && null}
      <div
        ref={shellRef}
        className="fixed inset-0 z-[60] bg-black flex flex-col select-none"
      >
        {/* Yuqori panel */}
        <div className="flex items-center gap-2 px-3 py-2 bg-[#0b0b0b] border-b border-[#1e1e1e] shrink-0">
          <button
            onClick={closeGame}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#181818] border border-[#2a2a2a] text-[#f5f5f5] inline-flex items-center gap-1 text-xs font-medium"
            aria-label="Chiqish"
          >
            <ArrowLeft className="w-4 h-4" /> Chiqish
          </button>
          <div className="flex-1 text-center min-w-0">
            <div className="font-display text-sm font-bold truncate">
              {meta.emoji} {meta.title}
            </div>
            <div className="text-[10px] text-[#888888] font-mono">
              Ball: {score} · ~{estimateGameCoins(meta.key, score, owned)} coin
            </div>
          </div>
          <button
            onClick={() => setShopOpen(true)}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#181818] border border-[#2a2a2a] text-[#E7B94D] inline-flex items-center gap-1 text-xs font-medium"
            aria-label="Do‘kon"
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="hidden sm:inline">Do‘kon</span>
          </button>
          <button
            onClick={() => void toggleFullscreen()}
            className="min-h-[38px] px-2.5 rounded-lg bg-[#181818] border border-[#2a2a2a] text-[#f5f5f5] inline-flex items-center gap-1 text-xs font-medium"
            aria-label="Kattalashtirish"
          >
            {isFull ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFull ? 'Kichraytirish' : 'Kattalashtirish'}</span>
          </button>
        </div>

        {/* O‘yin maydoni */}
        <div className="relative flex-1 min-h-0">
          {runId > 0 && meta.embed && (
            <iframe
              key={runId}
              src={iframeSrc(meta.key, owned)}
              title={meta.title}
              className="absolute inset-0 w-full h-full border-0 bg-black"
              allow="autoplay; fullscreen; gamepad"
              allowFullScreen
            />
          )}

          {/* Natija ekrani */}
          {result && (
            <div className="absolute inset-0 z-10 bg-black/80 flex items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-2xl bg-[#141414] border border-[#2a2a2a] p-6 text-center">
                <div className="text-4xl mb-2">{meta.emoji}</div>
                <div className="font-display text-xl font-bold mb-1">O‘yin tugadi</div>
                <div className="text-sm text-[#9a9a9a] mb-4">
                  Ball: <span className="text-[#f5f5f5] font-mono">{score}</span>
                  {bests[meta.key] ? ` · rekord: ${bests[meta.key]}` : ''}
                </div>
                {result.loading ? (
                  <div className="text-sm text-[#E7B94D] py-2">Coinlar hisoblanmoqda...</div>
                ) : result.error ? (
                  <div className="text-sm text-red-400 py-2">{result.error}</div>
                ) : (
                  <>
                    <div className="rounded-xl bg-[#1a1710] border border-[#E7B94D]/30 py-3 mb-2">
                      <div className="text-2xl font-mono font-bold text-[#E7B94D]">+{result.reward ?? 0} coin</div>
                      <div className="text-[11px] text-[#9a9a9a] mt-0.5">balansingizga qo‘shildi</div>
                    </div>
                    <div className="text-[11px] text-[#777777] mb-4">
                      Bugun o‘yinlardan olinadigan limit: {result.dailyLeft ?? 0} / {result.dailyLimit ?? 0} coin qoldi
                    </div>
                  </>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={replay}
                    className="flex-1 min-h-[44px] rounded-xl bg-[#E7B94D] text-[#090909] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" /> Yana o‘ynash
                  </button>
                  <button
                    onClick={closeGame}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1d1d1d] border border-[#2f2f2f] text-sm"
                  >
                    Chiqish
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Do‘kon paneli */}
          {shopOpen && (
            <div className="absolute inset-0 z-20 bg-black/75 flex justify-end" onClick={() => setShopOpen(false)}>
              <div
                className="w-full max-w-sm h-full bg-[#101010] border-l border-[#242424] flex flex-col"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b border-[#1e1e1e]">
                  <div>
                    <div className="font-display font-bold">O‘yin do‘koni</div>
                    <div className="text-[11px] text-[#888888]">{meta.title} buyumlari</div>
                  </div>
                  <button
                    onClick={() => setShopOpen(false)}
                    className="w-10 h-10 rounded-lg bg-[#191919] border border-[#2a2a2a] flex items-center justify-center"
                    aria-label="Yopish"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-4 py-2.5 text-xs text-[#E7B94D] border-b border-[#1e1e1e] flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5" /> Balans: {formatCoins(displayCoins)} coin
                </div>
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                  {meta.items.map((item) => {
                    const key = `game:${meta.key}:${item.id}`;
                    const isOwned = owned.has(key);
                    const busy = buying === item.id;
                    return (
                      <div key={item.id} className="rounded-xl bg-[#161616] border border-[#262626] p-3.5">
                        <div className="flex items-start gap-3">
                          <span className="text-2xl">{item.emoji}</span>
                          <div className="flex-1 min-w-0">
                            <div className="font-semibold text-sm">{item.name}</div>
                            <div className="text-xs text-[#9a9a9a] mt-0.5">{item.desc}</div>
                          </div>
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <span className="font-mono text-sm text-[#E7B94D]">{formatCoins(item.price)} coin</span>
                          {isOwned ? (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                              <Check className="w-4 h-4" /> Sizda bor
                            </span>
                          ) : (
                            <button
                              disabled={busy || Boolean(buying)}
                              onClick={() => void buyItem(meta.key, item.id)}
                              className="min-h-[36px] px-3.5 rounded-lg bg-[#E7B94D] text-[#090909] text-xs font-semibold disabled:opacity-50"
                            >
                              {busy ? 'Olinmoqda...' : 'Sotib olish'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  <p className="text-[11px] text-[#777777] leading-relaxed">
                    Buyumlar bir marta olinadi va doim saqlanadi. “Kattalashtirish” tugmasi o‘yinni to‘liq ekranga ochadi.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
