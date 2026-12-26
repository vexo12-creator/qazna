import { todayKey } from '../lib/economy';
import { isConfigured, rows, db } from '../lib/api';
import { useEffect, useState } from 'react';
import { Crown } from 'lucide-react';
import { formatCompact } from '../lib/economy';
import type { ClanItem, UserProfile } from '../types/domain';

type BoardKind = 'global' | 'daily' | 'weekly' | 'referral' | 'clan' | 'quiz' | 'achievement';

const BOARD_LABELS: Record<BoardKind, string> = {
  global: 'Global',
  daily: 'Kunlik',
  weekly: 'Haftalik',
  referral: 'Referral',
  clan: 'Klanlar',
  quiz: 'Quiz',
  achievement: 'Yutuqlar',
};

export function LeaderboardPanel() {
  const [kind, setKind] = useState<BoardKind>('global');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clans, setClans] = useState<ClanItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isConfigured) return setLoading(false);
    setLoading(true);
    if (kind === 'clan') {
      rows<ClanItem>(db.from('clans').select('*').order('totalCoins', { ascending: false }).limit(25))
        .then(setClans)
        .finally(() => setLoading(false));
      return;
    }
    const fieldMap: Record<Exclude<BoardKind, 'clan'>, string> = {
      global: 'lifetimeCoins', daily: 'dailyCoins', weekly: 'weeklyCoins',
      referral: 'referralCount', quiz: 'bestQuizPercent', achievement: 'achievementsCount',
    };
    let q = db.from('profiles').select('*').order(fieldMap[kind], { ascending: false }).limit(25);
    // eski kun/haftaning natijalari reytingga kirmaydi
    if (kind === 'daily') q = q.eq('dayKey', todayKey());
    if (kind === 'weekly') {
      const d = new Date(todayKey() + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      q = q.eq('weekKey', d.toISOString().slice(0, 10));
    }
    rows<UserProfile>(q).then(setUsers).finally(() => setLoading(false));
  }, [kind]);

  const metricForUser = (u: UserProfile): string => {
    switch (kind) {
      case 'global':
        return `${formatCompact(u.lifetimeCoins)} coin`;
      case 'daily':
        return `${formatCompact(u.dailyCoins || 0)} coin`;
      case 'weekly':
        return `${formatCompact(u.weeklyCoins || 0)} coin`;
      case 'referral':
        return `${u.referralCount || 0} do‘st`;
      case 'quiz':
        return `${u.bestQuizPercent || 0}%`;
      case 'achievement':
        return `${u.achievementsCount || 0} yutuq`;
      default:
        return '';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {(Object.keys(BOARD_LABELS) as BoardKind[]).map((b) => (
          <button
            key={b}
            onClick={() => setKind(b)}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              kind === b
                ? 'bg-[#E7B94D] text-[#090909]'
                : 'bg-[#151515] border border-[#242424] text-[#888888] hover:text-[#F5F5F5]'
            }`}
          >
            {BOARD_LABELS[b]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="py-10 text-center text-sm text-[#888888]">Reyting yuklanmoqda...</div>
      ) : kind === 'clan' ? (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] divide-y divide-[#222222] overflow-hidden">
          {clans.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#888888]">Hali klanlar mavjud emas.</div>
          ) : (
            clans.map((c, idx) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-7 text-center font-mono text-sm font-bold ${idx < 3 ? 'text-[#E7B94D]' : 'text-[#888888]'}`}>
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F5F5F5] truncate">{c.name}</div>
                    <div className="text-xs text-[#888888]">{c.memberCount} a’zo · [{c.tag}]</div>
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-[#E7B94D] tabular-nums shrink-0">
                  {formatCompact(c.totalCoins)}
                </span>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#151515] border border-[#242424] divide-y divide-[#222222] overflow-hidden">
          {users.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#888888]">Hali foydalanuvchilar reytingi shakllanmagan.</div>
          ) : (
            users.map((u, idx) => (
              <div
                key={u.uid}
                className={`p-4 flex items-center justify-between gap-4 ${idx === 0 ? 'bg-[#E7B94D]/[0.06]' : ''}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`w-7 flex items-center justify-center font-mono text-sm font-bold ${idx === 0 ? 'text-[#E7B94D]' : idx === 1 ? 'text-[#D4D4D8]' : idx === 2 ? 'text-[#D97706]' : 'text-[#888888]'}`}>
                    {idx === 0 ? <Crown className="w-4 h-4" /> : idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#1F1F1F] border border-[#2E2E2E] flex items-center justify-center font-display text-sm font-semibold text-[#E7B94D] shrink-0">
                    {u.avatarInitial || 'Q'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F5F5F5] truncate">{u.displayName}</div>
                    <div className="text-xs text-[#888888] truncate">
                      @{u.username} · Daraja {u.level}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-[#F5F5F5] tabular-nums shrink-0">
                  {metricForUser(u)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
