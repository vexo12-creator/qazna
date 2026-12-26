import { rows, db } from '../lib/api';
import { useEffect, useState } from 'react';
import {
  Award,
  Copy,
  History,
  LogOut,
  ShieldCheck,
  Ticket,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { AdminPanel } from '../components/AdminPanel';
import { ClanPanel } from '../components/ClanPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { useApp } from '../context/AppContext';
import {
  ACHIEVEMENTS_CATALOG,
  getLevelFromXp,
  PROFILE_FRAMES,
} from '../lib/catalog';
import { copyToClipboard, formatCoins } from '../lib/economy';
import type { Transaction } from '../types/domain';

type ProfileTab = 'overview' | 'clans' | 'ranking' | 'achievements' | 'history' | 'admin';

export function ProfileView() {
  const {
    user,
    profile,
    privateInfo,
    isAdmin,
    openAuth,
    signOutUser,
    redeemPromoCode,
    updatePrivateSettings,
    notify,
    myBidCount,
  } = useApp();

  const [tab, setTab] = useState<ProfileTab>('overview');
  const [promoInput, setPromoInput] = useState('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    if (!user || tab !== 'history') return;
    rows<Transaction>(db.from('transactions').select('*').order('id', { ascending: false }).limit(30)).then(setTransactions);
  }, [user, tab]);

  const frame = PROFILE_FRAMES[profile?.frameId || 'default'] ?? PROFILE_FRAMES.default;
  const levelInfo = getLevelFromXp(profile?.xp ?? 0);

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-8 space-y-6">
      {/* Header Card */}
      <div className="rounded-3xl bg-[#151515] border border-[#242424] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        {user && profile ? (
          <>
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`w-16 h-16 rounded-full bg-[#1F1F1F] flex items-center justify-center font-display text-2xl font-bold text-[#E7B94D] shrink-0 ${frame.ringClass}`}
              >
                {profile.avatarInitial || 'Q'}
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-semibold text-[#F5F5F5] truncate">
                  {profile.displayName}
                </h1>
                <div className="text-xs text-[#888888] truncate mt-0.5">
                  @{profile.username} · {levelInfo.title} · Daraja {levelInfo.level}
                </div>
                {profile.telegramId && (
                  <div className="text-[11px] font-mono text-[#3B82F6] mt-0.5">Telegram ID: {profile.telegramId}</div>
                )}
                <button
                  onClick={async () => {
                    const ok = await copyToClipboard(profile.uid);
                    notify(ok ? 'User ID nusxalandi.' : 'Xatolik.', ok ? 'success' : 'error');
                  }}
                  className="mt-1.5 text-[11px] font-mono text-[#888888] hover:text-[#E7B94D] flex items-center gap-1"
                >
                  ID: {profile.uid.slice(0, 12)}... <Copy className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <div className="text-left sm:text-right">
                <div className="text-xs text-[#888888]">Coin balans</div>
                <div className="font-mono tabular-nums text-2xl font-bold text-[#E7B94D]">
                  {formatCoins(profile.coins)}
                </div>
              </div>
              <button
                onClick={signOutUser}
                aria-label="Chiqish"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1F1F1F] border border-[#2A2A2A] flex items-center justify-center text-[#888888] hover:text-[#F5F5F5]"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </>
        ) : (
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-semibold text-[#F5F5F5]">Shaxsiy Profil</h1>
              <p className="text-sm text-[#888888] mt-1">
                Klanlar, reytinglar, yutuqlar va tranzaksiya tarixini ko‘rish uchun kiring.
              </p>
            </div>
            <button
              onClick={openAuth}
              className="min-h-[46px] px-6 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm whitespace-nowrap shrink-0"
            >
              Hisobni saqlash
            </button>
          </div>
        )}
      </div>

      {/* Sub Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {([
          { id: 'overview', label: 'Umumiy', icon: User },
          { id: 'clans', label: 'Klanlar', icon: Users },
          { id: 'ranking', label: 'Reyting', icon: Trophy },
          { id: 'achievements', label: 'Yutuqlar', icon: Award },
          { id: 'history', label: 'Tarix', icon: History },
          ...(isAdmin ? [{ id: 'admin' as const, label: 'Admin', icon: ShieldCheck }] : []),
        ]).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as ProfileTab)}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                tab === t.id
                  ? 'bg-[#E7B94D] text-[#090909]'
                  : 'bg-[#151515] border border-[#242424] text-[#888888] hover:text-[#F5F5F5]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Promo code */}
          <div className="lg:col-span-6 rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F5F5]">
              <Ticket className="w-4 h-4 text-[#E7B94D]" /> Promo-kod faollashtirish
            </div>
            <p className="text-xs text-[#888888]">
              Har bir promo-koddan bir marta foydalanish mumkin.
            </p>
            <div className="flex gap-2">
              <input
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="Masalan: QAZNA2026"
                maxLength={24}
                className="flex-1 h-11 rounded-xl bg-[#0D0D0D] border border-[#2A2A2A] px-3.5 font-mono text-sm text-[#F5F5F5] focus:outline-none focus:border-[#E7B94D]"
              />
              <button
                onClick={async () => {
                  await redeemPromoCode(promoInput);
                  setPromoInput('');
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#E7B94D] text-[#090909] font-semibold text-sm"
              >
                Olish
              </button>
            </div>
          </div>

          {/* Preferences */}
          <div className="lg:col-span-6 rounded-2xl bg-[#151515] border border-[#242424] p-5 space-y-3">
            <div className="text-sm font-semibold text-[#F5F5F5]">Ilova sozlamalari</div>
            {user && privateInfo ? (
              <div className="divide-y divide-[#222222]">
                {[
                  { key: 'hapticsEnabled' as const, label: 'Taktil tebranish (Haptics)' },
                  { key: 'notificationsEnabled' as const, label: 'Bildirishnomalar' },
                  { key: 'soundEnabled' as const, label: 'Ovoz effektlari' },
                ].map((opt) => (
                  <div key={opt.key} className="py-3 flex items-center justify-between">
                    <span className="text-sm text-[#D4D4D4]">{opt.label}</span>
                    <button
                      onClick={() => updatePrivateSettings({ [opt.key]: !privateInfo[opt.key] })}
                      className={`w-12 h-7 rounded-full transition-colors p-0.5 ${
                        privateInfo[opt.key] ? 'bg-[#E7B94D]' : 'bg-[#2A2A2A]'
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full bg-[#090909] transition-transform ${
                          privateInfo[opt.key] ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#888888]">Sozlamalarni saqlash uchun tizimga kiring.</p>
            )}
          </div>

          {/* Stats Summary */}
          {profile && (
            <div className="lg:col-span-12 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ['Jami bosish', formatCoins(profile.totalTaps)],
                ['Yaratilgan quizlar', profile.quizzesCreated],
                ['Yechilgan quizlar', profile.quizzesTaken],
                ['Eng yaxshi natija', `${profile.bestQuizPercent}%`],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded-2xl bg-[#151515] border border-[#242424] p-4">
                  <div className="text-xs text-[#888888]">{k}</div>
                  <div className="font-mono text-xl font-bold text-[#F5F5F5] mt-1 tabular-nums">{v}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'clans' && <ClanPanel />}
      {tab === 'ranking' && <LeaderboardPanel />}

      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ACHIEVEMENTS_CATALOG.map((ach) => {
            const unlocked = profile ? profile.achievements.includes(ach.id) || ach.check(profile, myBidCount) : false;
            return (
              <div
                key={ach.id}
                className={`rounded-2xl border p-4 ${
                  unlocked
                    ? 'bg-[#17140E] border-[#E7B94D]/45'
                    : 'bg-[#151515] border-[#242424] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className={unlocked ? 'text-[#E7B94D] font-medium' : 'text-[#888888]'}>
                    {unlocked ? 'Ochilgan' : ach.condition}
                  </span>
                  <span className="font-mono text-[#E7B94D] tabular-nums">+{formatCoins(ach.reward)}</span>
                </div>
                <div className="font-display text-base font-semibold text-[#F5F5F5]">{ach.title}</div>
                <p className="text-xs text-[#888888] mt-1">{ach.description}</p>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] divide-y divide-[#222222] overflow-hidden">
          {!user ? (
            <div className="p-8 text-center text-sm text-[#888888]">Tarixni ko‘rish uchun kiring.</div>
          ) : transactions.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#888888]">Hozircha tranzaksiyalar yo‘q.</div>
          ) : (
            transactions.map((tx) => (
              <div key={tx.id} className="p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm text-[#F5F5F5] truncate">{tx.note}</div>
                  <div className="text-xs text-[#888888]">{tx.type}</div>
                </div>
                <span className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${tx.amount >= 0 ? 'text-[#E7B94D]' : 'text-[#D4D4D4]'}`}>
                  {tx.amount >= 0 ? '+' : ''}{formatCoins(tx.amount)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'admin' && <AdminPanel />}
    </div>
  );
}
