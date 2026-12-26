import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarCheck2,
  Flame,
  Gavel,
  Snowflake,
  Sun,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ASSETS, COIN_SKINS, getLevelFromXp } from '../lib/catalog';
import { formatCoins, todayKey } from '../lib/economy';

interface FloatChip {
  id: number;
  x: number;
  y: number;
  value: number;
}

export function TapView() {
  const {
    profile,
    user,
    openAuth,
    displayCoins,
    displayEnergy,
    effectiveTapPower,
    effectiveMultiplier,
    handleTap,
    claimDailyBonus,
    setActiveTab,
    notify,
    settings,
  } = useApp();

  const [floats, setFloats] = useState<FloatChip[]>([]);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, scale: 1 });
  const [imgFailed, setImgFailed] = useState(false);
  const floatIdRef = useRef(0);
  const coinRef = useRef<HTMLButtonElement | null>(null);

  const maxEnergy = profile?.maxEnergy ?? 1000;
  const energyPct = Math.max(0, Math.min(100, Math.round((displayEnergy / maxEnergy) * 100)));
  const levelInfo = getLevelFromXp(profile?.xp ?? 0);
  const skinKey = profile?.coinSkinId ?? 'classic_gold';
  const skin = COIN_SKINS[skinKey] ?? COIN_SKINS.classic_gold;
  const dailyClaimed = profile?.lastDailyClaim === todayKey();
  const multSecondsLeft =
    profile && profile.multiplierUntil > Date.now()
      ? Math.max(0, Math.ceil((profile.multiplierUntil - Date.now()) / 1000))
      : 0;

  const onCoinPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = coinRef.current?.getBoundingClientRect();
    const res = handleTap();
    if (res.blocked) {
      notify('Energiya tugadi. Biroz kuting yoki Boost orqali to‘ldiring.', 'info');
      return;
    }

    if (rect) {
      const relX = e.clientX - rect.left;
      const relY = e.clientY - rect.top;
      const nx = (relX / rect.width - 0.5) * 2;
      const ny = (relY / rect.height - 0.5) * 2;
      setTilt({ rx: -ny * 14, ry: nx * 14, scale: 0.96 });

      const id = ++floatIdRef.current;
      setFloats((prev) => [...prev.slice(-14), { id, x: relX, y: relY, value: res.gained }]);
      window.setTimeout(() => {
        setFloats((prev) => prev.filter((item) => item.id !== id));
      }, 760);
    }
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, scale: 1 });

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6">
      {settings?.announcement && (
        <div className="mb-5 rounded-xl bg-[#151515] border border-[#242424] px-4 py-2.5 flex items-center justify-between gap-4">
          <p className="text-xs sm:text-sm text-[#D4D4D4] truncate">{settings.announcement}</p>
          <button
            onClick={() => setActiveTab('tasks')}
            className="text-xs font-medium text-[#E7B94D] hover:text-[#F3CC6C] whitespace-nowrap shrink-0 flex items-center gap-1"
          >
            Ko‘rish <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Main Clicker Stage */}
        <section className="lg:col-span-7 flex flex-col items-center justify-between rounded-3xl bg-gradient-to-b from-[#171512] to-[#0E0E0E] border border-[#2A251B] px-5 py-7 sm:p-8 min-h-[540px]">
          {/* Balance & Level header */}
          <div className="w-full flex flex-col items-center text-center">
            <div className="flex items-center gap-2 text-xs text-[#888888] mb-2">
              <span>{levelInfo.title}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Daraja {levelInfo.level}</span>
              {effectiveMultiplier > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#E7B94D] font-medium tabular-nums">
                    x{effectiveMultiplier} ({Math.floor(multSecondsLeft / 60)}:{String(multSecondsLeft % 60).padStart(2, '0')})
                  </span>
                </>
              )}
            </div>

            <div className="font-mono tabular-nums text-[clamp(2.35rem,6vw,3.85rem)] font-bold tracking-tight text-[#F5F5F5] leading-none mb-3">
              {formatCoins(displayCoins)}
            </div>

            <div className="w-full max-w-xs h-1.5 bg-[#1F1F1F] rounded-full overflow-hidden mb-1">
              <div
                className="h-full bg-gradient-to-r from-[#A67B1F] to-[#E7B94D] transition-all duration-300"
                style={{ width: `${levelInfo.progress}%` }}
              />
            </div>
            <div className="text-[11px] text-[#888888] tabular-nums">
              {levelInfo.currentBaseXp} / {levelInfo.nextXp} XP · +{effectiveTapPower} / bosish
            </div>
          </div>

          {/* 3D Interactive Coin */}
          <div className="relative my-7 flex items-center justify-center">
            <div className="coin-ring" aria-hidden="true" />
            <div
              className="absolute inset-0 rounded-full blur-3xl opacity-25 pointer-events-none"
              style={{
                background: 'radial-gradient(circle, #E7B94D 0%, rgba(231,185,77,0.08) 55%, transparent 75%)',
                transform: 'scale(1.22)',
              }}
            />
            <motion.button
              ref={coinRef}
              type="button"
              onPointerDown={onCoinPointerDown}
              onPointerUp={resetTilt}
              onPointerLeave={resetTilt}
              onPointerCancel={resetTilt}
              aria-label="QAZNA coinni bosish"
              animate={{
                rotateX: tilt.rx,
                rotateY: tilt.ry,
                scale: tilt.scale,
              }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              style={{ transformPerspective: 800 }}
              className={`coin-3d relative w-60 h-60 sm:w-72 sm:h-72 rounded-full border-4 ${skin.ring} overflow-hidden select-none touch-manipulation cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7B94D] bg-[#090909]`}
            >
              {!imgFailed ? (
                <img
                  src={ASSETS.coin}
                  alt="Rakun tanga"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImgFailed(true)}
                  style={{ filter: skin.filter }}
                  className="w-full h-full object-cover scale-[1.06] pointer-events-none select-none"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#F3CC6C] via-[#E7B94D] to-[#7A5711] flex items-center justify-center">
                  <span className="font-display text-5xl font-bold text-[#090909]">Q</span>
                </div>
              )}

              {/* Subtle specular sweep */}
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/10 to-transparent pointer-events-none" />

              {/* Floating +coin feedback */}
              <AnimatePresence>
                {floats.map((f) => (
                  <motion.span
                    key={f.id}
                    initial={{ opacity: 1, y: 0, scale: 0.9 }}
                    animate={{ opacity: 0, y: -76, scale: 1.12 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                    style={{ left: f.x, top: f.y }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-2xl font-bold text-[#F5F5F5] drop-shadow-[0_2px_10px_rgba(231,185,77,0.8)] pointer-events-none"
                  >
                    +{f.value}
                  </motion.span>
                ))}
              </AnimatePresence>
            </motion.button>
          </div>

          {/* Energy Bar + Actions */}
          <div className="w-full space-y-4">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 text-[#F5F5F5] font-medium">
                <Zap className="w-4 h-4 text-[#E7B94D]" />
                <span className="font-mono tabular-nums">
                  {displayEnergy} / {maxEnergy}
                </span>
              </div>
              <span className="text-xs text-[#888888] tabular-nums">
                +{profile?.energyRate ?? 1}/sek tiklanish
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-[#1B1B1B] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#A67B1F] via-[#E7B94D] to-[#F3CC6C] transition-[width] duration-200"
                style={{ width: `${energyPct}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                onClick={claimDailyBonus}
                className={`min-h-[46px] rounded-xl px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  dailyClaimed
                    ? 'bg-[#1A1A1A] text-[#888888] border border-[#242424]'
                    : 'bg-[#E7B94D] text-[#090909] hover:bg-[#F3CC6C]'
                }`}
              >
                <CalendarCheck2 className="w-4 h-4" />
                {dailyClaimed ? `Seriya: ${profile?.streak ?? 0} kun` : 'Kunlik bonus'}
              </button>

              <button
                onClick={() => setActiveTab('boost')}
                className="min-h-[46px] rounded-xl px-4 py-2.5 text-sm font-medium bg-[#1A1A1A] text-[#F5F5F5] border border-[#282828] hover:border-[#E7B94D]/60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <Flame className="w-4 h-4 text-[#E7B94D]" />
                Boost markazi
              </button>
            </div>

            {!user && (
              <p className="text-center text-xs text-[#888888]">
                Sinov rejimidasiz.{' '}
                <button onClick={openAuth} className="text-[#E7B94D] underline underline-offset-4 hover:text-[#F3CC6C]">
                  Kirish
                </button>{' '}
                orqali natijangizni saqlang va 1 000 coin oling.
              </p>
            )}
          </div>
        </section>

        {/* Secondary Right Rail: Economy summary & Viral portals */}
        <aside className="lg:col-span-5 flex flex-col gap-5">
          {/* Compact Stat Strip */}
          <div className="grid grid-cols-2 gap-4 rounded-2xl bg-[#151515] border border-[#242424] p-5">
            <div>
              <div className="text-xs text-[#888888] mb-1">Jami bosishlar</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#F5F5F5]">
                {formatCoins(profile?.totalTaps ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#888888] mb-1">Umumiy daromad</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#E7B94D]">
                {formatCoins(profile?.lifetimeCoins ?? displayCoins)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#888888] mb-1">Taklif qilinganlar</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#F5F5F5]">
                {profile?.referralCount ?? 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#888888] mb-1">Kunlik seriya</div>
              <div className="font-mono tabular-nums text-xl font-semibold text-[#F5F5F5]">
                {profile?.streak ?? 0} kun
              </div>
            </div>
          </div>

          {/* Friend Quiz Viral Spotlight */}
          <div className="rounded-2xl bg-[#151515] border border-[#242424] p-6 flex flex-col justify-between flex-1">
            <div>
              <div className="text-xs text-[#888888] mb-2">Mavsumiy ijtimoiy o‘yin</div>
              <h2 className="font-display text-2xl font-semibold text-[#F5F5F5] mb-2 text-balance">
                Do‘sting seni qanchalik biladi?
              </h2>
              <p className="text-sm text-[#888888] leading-relaxed mb-5">
                5, 10 yoki 15 savolli shaxsiy test yarating. Qishki archa bezaklari yoki yozgi tropik orol har bir to‘g‘ri javobda jonlanadi.
              </p>

              <div className="grid grid-cols-2 gap-3 mb-5">
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-[#0E213A] to-[#163150] border border-[#27466B]/60">
                  <Snowflake className="w-5 h-5 text-[#93C5FD] mb-2" />
                  <div className="text-sm font-semibold text-[#F5F5F5]">Qishki Archa</div>
                  <div className="text-[11px] text-[#CBD5E1]/75 mt-0.5">Har javobga 1 bezak</div>
                </div>
                <div className="rounded-xl p-3.5 bg-gradient-to-br from-[#0D5B7A] to-[#1A8EA8] border border-[#38BDF8]/40">
                  <Sun className="w-5 h-5 text-[#FDE047] mb-2" />
                  <div className="text-sm font-semibold text-[#F5F5F5]">Yozgi Orol</div>
                  <div className="text-[11px] text-[#E0F2FE]/80 mt-0.5">Har javobga 1 element</div>
                </div>
              </div>
            </div>

            <button
              onClick={() => setActiveTab('tasks')}
              className="w-full min-h-[46px] rounded-xl bg-[#F5F5F5] text-[#090909] font-semibold text-sm hover:bg-white transition-colors flex items-center justify-center gap-2"
            >
              Quiz yaratish va ulashish
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Live Auction Teaser */}
          <button
            onClick={() => setActiveTab('auction')}
            className="text-left rounded-2xl bg-[#151515] border border-[#242424] hover:border-[#E7B94D]/50 p-5 flex items-center justify-between gap-4 transition-colors group"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-[#1F1F1F] flex items-center justify-center shrink-0">
                <Gavel className="w-5 h-5 text-[#E7B94D]" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-base font-semibold text-[#F5F5F5]">Jonli Auksion</div>
                <div className="text-xs text-[#888888] truncate">
                  Virtual coin bilan ochiq takliflar va xizmatlar bozori
                </div>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#888888] group-hover:text-[#E7B94D] shrink-0 transition-colors" />
          </button>
        </aside>
      </div>
    </div>
  );
}
